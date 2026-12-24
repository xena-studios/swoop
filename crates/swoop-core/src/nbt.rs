//! Minecraft's NBT format, read and written losslessly: `level.dat` (gzipped) and
//! `servers.dat` (plain). Compounds keep their order and strings keep their exact bytes
//! (Java's "modified UTF-8"), so a file read and written back is byte-for-byte the same
//! apart from what was changed.

use anyhow::{Context, Result, bail};
use std::io::{Read, Write};

/// Deeper than Minecraft itself allows (512), so anything the game wrote reads.
const MAX_DEPTH: usize = 512;
/// level.dat and servers.dat are kilobytes; refuse to unpack anything silly.
const MAX_UNPACKED: u64 = 64 * 1024 * 1024;
/// A tag takes many times more memory than its byte or two in the file, so they're counted too.
const MAX_TAGS: usize = 2_000_000;

#[derive(Debug, Clone, PartialEq)]
pub enum Tag {
    Byte(i8),
    Short(i16),
    Int(i32),
    Long(i64),
    Float(f32),
    Double(f64),
    ByteArray(Vec<i8>),
    String(Str),
    /// The element type is kept for empty lists (which the game writes as type 0 or the
    /// real type).
    List(u8, Vec<Tag>),
    Compound(Compound),
    IntArray(Vec<i32>),
    LongArray(Vec<i64>),
}

/// A string as stored: modified UTF-8 bytes.
#[derive(Clone, PartialEq, Eq, Default)]
pub struct Str(pub Vec<u8>);

impl std::fmt::Debug for Str {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{:?}", self.text())
    }
}

impl Str {
    pub fn new(s: &str) -> Self {
        Str(encode_mutf8(s))
    }
    pub fn text(&self) -> String {
        decode_mutf8(&self.0)
    }
}

/// Named tags in file order.
#[derive(Debug, Clone, PartialEq, Default)]
pub struct Compound(pub Vec<(Str, Tag)>);

impl Compound {
    pub fn get(&self, name: &str) -> Option<&Tag> {
        let key = encode_mutf8(name);
        self.0.iter().find(|(k, _)| k.0 == key).map(|(_, v)| v)
    }
    pub fn get_mut(&mut self, name: &str) -> Option<&mut Tag> {
        let key = encode_mutf8(name);
        self.0.iter_mut().find(|(k, _)| k.0 == key).map(|(_, v)| v)
    }
    /// Replace in place (keeping its position), or append.
    pub fn set(&mut self, name: &str, tag: Tag) {
        match self.get_mut(name) {
            Some(v) => *v = tag,
            None => self.0.push((Str::new(name), tag)),
        }
    }
    pub fn remove(&mut self, name: &str) -> Option<Tag> {
        let key = encode_mutf8(name);
        let i = self.0.iter().position(|(k, _)| k.0 == key)?;
        Some(self.0.remove(i).1)
    }
    pub fn compound(&self, name: &str) -> Option<&Compound> {
        match self.get(name)? {
            Tag::Compound(c) => Some(c),
            _ => None,
        }
    }
    pub fn compound_mut(&mut self, name: &str) -> Option<&mut Compound> {
        match self.get_mut(name)? {
            Tag::Compound(c) => Some(c),
            _ => None,
        }
    }
    pub fn string(&self, name: &str) -> Option<String> {
        match self.get(name)? {
            Tag::String(s) => Some(s.text()),
            _ => None,
        }
    }
    /// Any whole number type, widened.
    pub fn int(&self, name: &str) -> Option<i64> {
        match self.get(name)? {
            Tag::Byte(v) => Some(i64::from(*v)),
            Tag::Short(v) => Some(i64::from(*v)),
            Tag::Int(v) => Some(i64::from(*v)),
            Tag::Long(v) => Some(*v),
            _ => None,
        }
    }
}

/// A whole file: the root compound and its (usually empty) name.
#[derive(Debug, Clone, PartialEq)]
pub struct Root {
    pub name: Str,
    pub data: Compound,
    /// The file was gzipped (level.dat); written back the same way.
    pub gzip: bool,
}

impl Root {
    pub fn new(data: Compound, gzip: bool) -> Self {
        Root {
            name: Str::default(),
            data,
            gzip,
        }
    }
}

/// Read a file's bytes, gzipped or not.
pub fn read(bytes: &[u8]) -> Result<Root> {
    let gzip = bytes.starts_with(&[0x1f, 0x8b]);
    let plain = if gzip {
        let mut out = Vec::new();
        flate2::read::GzDecoder::new(bytes)
            .take(MAX_UNPACKED + 1)
            .read_to_end(&mut out)
            .context("the file isn't valid gzip")?;
        if out.len() as u64 > MAX_UNPACKED {
            bail!("the file is too big");
        }
        out
    } else {
        bytes.to_vec()
    };
    let (name, data) = read_plain(&plain)?;
    Ok(Root { name, data, gzip })
}

fn read_plain(bytes: &[u8]) -> Result<(Str, Compound)> {
    let mut r = Reader {
        b: bytes,
        i: 0,
        tags: 0,
    };
    if r.u8()? != 10 {
        bail!("not an NBT file (it doesn't start with a compound)");
    }
    let name = r.str()?;
    let data = r.compound(0)?;
    Ok((name, data))
}

/// The file's bytes: gzipped again when it was read gzipped.
pub fn write(root: &Root) -> Result<Vec<u8>> {
    let mut plain = vec![10];
    put_str(&mut plain, &root.name)?;
    put_compound(&mut plain, &root.data)?;
    if !root.gzip {
        return Ok(plain);
    }
    let mut gz = flate2::write::GzEncoder::new(Vec::new(), flate2::Compression::default());
    gz.write_all(&plain)?;
    Ok(gz.finish()?)
}

/// Read, change and write back a file in place (atomically).
pub fn edit<T>(
    path: &std::path::Path,
    change: impl FnOnce(&mut Compound) -> Result<T>,
) -> Result<T> {
    let bytes = std::fs::read(path).with_context(|| format!("reading {}", path.display()))?;
    let mut root = read(&bytes).with_context(|| format!("reading {}", path.display()))?;
    let out = change(&mut root.data)?;
    crate::net::write_atomic(path, &write(&root)?)?;
    Ok(out)
}

struct Reader<'a> {
    b: &'a [u8],
    i: usize,
    /// Tags read so far.
    tags: usize,
}

impl Reader<'_> {
    fn take(&mut self, n: usize) -> Result<&[u8]> {
        let end = self
            .i
            .checked_add(n)
            .filter(|e| *e <= self.b.len())
            .context("the file is cut short")?;
        let s = &self.b[self.i..end];
        self.i = end;
        Ok(s)
    }
    fn u8(&mut self) -> Result<u8> {
        Ok(self.take(1)?[0])
    }
    fn arr<const N: usize>(&mut self) -> Result<[u8; N]> {
        Ok(self.take(N)?.try_into()?)
    }
    /// A length prefix, checked against the bytes left so a bad file can't ask for gigabytes.
    fn len(&mut self, each: usize) -> Result<usize> {
        let n = i32::from_be_bytes(self.arr()?);
        let n = usize::try_from(n).map_err(|_| anyhow::anyhow!("negative length"))?;
        if n.saturating_mul(each.max(1)) > self.b.len() - self.i {
            bail!("the file is cut short");
        }
        Ok(n)
    }
    fn str(&mut self) -> Result<Str> {
        let n = u16::from_be_bytes(self.arr()?) as usize;
        Ok(Str(self.take(n)?.to_vec()))
    }
    fn compound(&mut self, depth: usize) -> Result<Compound> {
        if depth > MAX_DEPTH {
            bail!("the file nests too deep");
        }
        let mut out = Vec::new();
        loop {
            let tag = self.u8()?;
            if tag == 0 {
                return Ok(Compound(out));
            }
            let name = self.str()?;
            out.push((name, self.payload(tag, depth)?));
        }
    }
    fn payload(&mut self, tag: u8, depth: usize) -> Result<Tag> {
        self.tags += 1;
        if self.tags > MAX_TAGS {
            bail!("the file is too big");
        }
        Ok(match tag {
            1 => Tag::Byte(i8::from_be_bytes(self.arr()?)),
            2 => Tag::Short(i16::from_be_bytes(self.arr()?)),
            3 => Tag::Int(i32::from_be_bytes(self.arr()?)),
            4 => Tag::Long(i64::from_be_bytes(self.arr()?)),
            5 => Tag::Float(f32::from_bits(u32::from_be_bytes(self.arr()?))),
            6 => Tag::Double(f64::from_bits(u64::from_be_bytes(self.arr()?))),
            7 => {
                let n = self.len(1)?;
                Tag::ByteArray(self.take(n)?.iter().map(|b| *b as i8).collect())
            }
            8 => Tag::String(self.str()?),
            9 => {
                let t = self.u8()?;
                let n = self.len(1)?;
                if t == 0 && n > 0 {
                    bail!("a list of nothing has items");
                }
                let mut items = Vec::with_capacity(n.min(4096));
                for _ in 0..n {
                    items.push(self.payload(t, depth + 1)?);
                }
                Tag::List(t, items)
            }
            10 => Tag::Compound(self.compound(depth + 1)?),
            11 => {
                let n = self.len(4)?;
                Tag::IntArray(
                    self.take(n * 4)?
                        .as_chunks::<4>()
                        .0
                        .iter()
                        .map(|c| i32::from_be_bytes(*c))
                        .collect(),
                )
            }
            12 => {
                let n = self.len(8)?;
                Tag::LongArray(
                    self.take(n * 8)?
                        .as_chunks::<8>()
                        .0
                        .iter()
                        .map(|c| i64::from_be_bytes(*c))
                        .collect(),
                )
            }
            _ => bail!("unknown NBT tag {tag}"),
        })
    }
}

fn id(tag: &Tag) -> u8 {
    match tag {
        Tag::Byte(_) => 1,
        Tag::Short(_) => 2,
        Tag::Int(_) => 3,
        Tag::Long(_) => 4,
        Tag::Float(_) => 5,
        Tag::Double(_) => 6,
        Tag::ByteArray(_) => 7,
        Tag::String(_) => 8,
        Tag::List(..) => 9,
        Tag::Compound(_) => 10,
        Tag::IntArray(_) => 11,
        Tag::LongArray(_) => 12,
    }
}

fn put_str(out: &mut Vec<u8>, s: &Str) -> Result<()> {
    let n = u16::try_from(s.0.len()).context("a string is longer than NBT allows")?;
    out.extend(n.to_be_bytes());
    out.extend(&s.0);
    Ok(())
}

fn put_len(out: &mut Vec<u8>, n: usize) -> Result<()> {
    out.extend(i32::try_from(n).context("too long for NBT")?.to_be_bytes());
    Ok(())
}

fn put_compound(out: &mut Vec<u8>, c: &Compound) -> Result<()> {
    for (name, tag) in &c.0 {
        out.push(id(tag));
        put_str(out, name)?;
        put_payload(out, tag)?;
    }
    out.push(0);
    Ok(())
}

fn put_payload(out: &mut Vec<u8>, tag: &Tag) -> Result<()> {
    match tag {
        Tag::Byte(v) => out.extend(v.to_be_bytes()),
        Tag::Short(v) => out.extend(v.to_be_bytes()),
        Tag::Int(v) => out.extend(v.to_be_bytes()),
        Tag::Long(v) => out.extend(v.to_be_bytes()),
        Tag::Float(v) => out.extend(v.to_bits().to_be_bytes()),
        Tag::Double(v) => out.extend(v.to_bits().to_be_bytes()),
        Tag::ByteArray(v) => {
            put_len(out, v.len())?;
            out.extend(v.iter().map(|b| *b as u8));
        }
        Tag::String(s) => put_str(out, s)?,
        Tag::List(t, items) => {
            if let Some(bad) = items.iter().find(|i| id(i) != *t) {
                bail!("a list of type {t} holds a {}", id(bad));
            }
            out.push(*t);
            put_len(out, items.len())?;
            for i in items {
                put_payload(out, i)?;
            }
        }
        Tag::Compound(c) => put_compound(out, c)?,
        Tag::IntArray(v) => {
            put_len(out, v.len())?;
            for x in v {
                out.extend(x.to_be_bytes());
            }
        }
        Tag::LongArray(v) => {
            put_len(out, v.len())?;
            for x in v {
                out.extend(x.to_be_bytes());
            }
        }
    }
    Ok(())
}

/// Java's modified UTF-8: U+0000 as two bytes, characters outside the BMP as two
/// three-byte surrogates.
pub fn encode_mutf8(s: &str) -> Vec<u8> {
    let mut out = Vec::with_capacity(s.len());
    for unit in s.encode_utf16() {
        match unit {
            1..=0x7f => out.push(unit as u8),
            0 | 0x80..=0x7ff => {
                out.push(0xc0 | (unit >> 6) as u8);
                out.push(0x80 | (unit & 0x3f) as u8);
            }
            _ => {
                out.push(0xe0 | (unit >> 12) as u8);
                out.push(0x80 | ((unit >> 6) & 0x3f) as u8);
                out.push(0x80 | (unit & 0x3f) as u8);
            }
        }
    }
    out
}

/// The other way; anything malformed becomes U+FFFD.
pub fn decode_mutf8(b: &[u8]) -> String {
    let mut units = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        let c = b[i];
        let cont = |j: usize| {
            b.get(j)
                .filter(|x| *x & 0xc0 == 0x80)
                .map(|x| u16::from(x & 0x3f))
        };
        if c < 0x80 {
            units.push(u16::from(c));
            i += 1;
        } else if c & 0xe0 == 0xc0 {
            match cont(i + 1) {
                Some(x) => units.push((u16::from(c & 0x1f) << 6) | x),
                None => units.push(0xfffd),
            }
            i += 2;
        } else if c & 0xf0 == 0xe0 {
            match (cont(i + 1), cont(i + 2)) {
                (Some(x), Some(y)) => units.push((u16::from(c & 0x0f) << 12) | (x << 6) | y),
                _ => units.push(0xfffd),
            }
            i += 3;
        } else {
            units.push(0xfffd);
            i += 1;
        }
    }
    String::from_utf16_lossy(&units)
}

#[cfg(test)]
mod tests {
    use super::*;

    const FIXTURES: [&[u8]; 4] = [
        include_bytes!("gamefiles/testdata/level-1.8.9.dat"),
        include_bytes!("gamefiles/testdata/level-1.16.5.dat"),
        include_bytes!("gamefiles/testdata/level-26.4.1.dat"),
        include_bytes!("gamefiles/testdata/world_gen_settings-26.4.1.dat"),
    ];

    fn gunzip(b: &[u8]) -> Vec<u8> {
        let mut out = Vec::new();
        flate2::read::GzDecoder::new(b)
            .read_to_end(&mut out)
            .unwrap();
        out
    }

    #[test]
    fn huge_files_are_refused() {
        // A list of three million empty compounds: a byte each in the file, far more in memory.
        let n = 3_000_000u32;
        let mut plain = vec![10, 0, 0, 9, 0, 1, b'l', 10];
        plain.extend(n.to_be_bytes());
        plain.resize(plain.len() + n as usize + 1, 0);
        assert!(read(&plain).unwrap_err().to_string().contains("too big"));
        let mut gz = flate2::write::GzEncoder::new(Vec::new(), flate2::Compression::fast());
        gz.write_all(&vec![0; MAX_UNPACKED as usize + 1]).unwrap();
        let e = read(&gz.finish().unwrap()).unwrap_err();
        assert!(e.to_string().contains("too big"));
    }

    #[test]
    fn real_files_round_trip_byte_for_byte() {
        for f in FIXTURES {
            let root = read(f).unwrap();
            assert!(root.gzip);
            let again = write(&root).unwrap();
            assert_eq!(gunzip(&again), gunzip(f));
            assert_eq!(read(&again).unwrap(), root);
        }
    }

    #[test]
    fn changing_one_field_keeps_the_rest() {
        let mut root = read(FIXTURES[1]).unwrap();
        let before = root.data.compound("Data").unwrap().clone();
        let data = root.data.compound_mut("Data").unwrap();
        data.set("LevelName", Tag::String(Str::new("Renamed ✨ \u{1F600}")));
        let after = read(&write(&root).unwrap()).unwrap();
        let data = after.data.compound("Data").unwrap();
        assert_eq!(data.string("LevelName").unwrap(), "Renamed ✨ \u{1F600}");
        assert_eq!(data.0.len(), before.0.len());
        for ((k1, v1), (k2, v2)) in before.0.iter().zip(&data.0) {
            assert_eq!(k1, k2);
            if k1.text() != "LevelName" {
                assert_eq!(v1, v2);
            }
        }
    }

    #[test]
    fn modified_utf8() {
        assert_eq!(encode_mutf8("a\0b"), [b'a', 0xc0, 0x80, b'b']);
        // U+1F600 is a surrogate pair, three bytes each.
        assert_eq!(
            encode_mutf8("\u{1F600}"),
            [0xed, 0xa0, 0xbd, 0xed, 0xb8, 0x80]
        );
        for s in ["", "plain", "é ß 中文", "a\0b", "\u{1F600} x"] {
            assert_eq!(decode_mutf8(&encode_mutf8(s)), s);
        }
        assert_eq!(decode_mutf8(&[0xff]), "\u{fffd}");
    }

    #[test]
    fn bad_files_are_errors_not_panics() {
        assert!(read(b"").is_err());
        assert!(read(&[10, 0, 0, 9, 0, 1, b'x', 3, 0x7f, 0xff, 0xff, 0xff]).is_err());
        assert!(read(&[10, 0, 0, 7, 0, 1, b'x', 0xff, 0xff, 0xff, 0xff]).is_err());
        assert!(read(&[10, 0, 0, 99, 0, 0]).is_err());
        let mut deep = vec![10, 0, 0];
        for _ in 0..600 {
            deep.extend([10, 0, 0]);
        }
        assert!(read(&deep).is_err());
        // Every prefix of a real file fails cleanly.
        let plain = gunzip(FIXTURES[0]);
        for n in 0..plain.len() {
            let _ = read(&plain[..n]);
        }
    }
}
