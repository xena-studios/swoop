# The twelve artists

Each style is drawn as if by a different person. Every artist has their own file (or folder) in
`designs/`, with their own way of picking colours, shading, and drawing faces, hair, clothes and
creatures. They share `uv.mjs` and nothing else: where the pixels of a skin are, colour
arithmetic, and writing the files. None of them is based on a real artist.

## Who they're by

Every skin has an `author`, one of three pen names for its style (one for the small cookie set; 34 in all, in `styles.mjs`;
`authors.mjs` says whose each skin is). The gallery shows them as "Juniper Vale for Swoop". These
are Swoop's own skins, drawn for Swoop: we don't say or suggest that players uploaded them, and the
names never come with made-up biographies, likes or download counts. A pen name is two words with a
space, which a Minecraft account can't have, and isn't the name of a real artist or skin maker.
`check.mjs` checks the rest.

## 1. painterly

Paints with light. Every material is a six-step ramp that turns in hue as it darkens (reds to
crimson, greens to teal), lit from above and a little from one side. Loves knitwear, denim and
fur, and gives each its own texture. Soft clusters, never noise. Eyes have a white, an iris and a
glint. The most detailed fabrics of all. Draws people you might meet, a third of them somewhere
unlikely.

## 2. flat

Cuts characters out of coloured paper. One solid colour a shape, and at most one darker piece laid
under it, with a hard edge. No folds, texture or noise. Picks from a small box of poster colours.
Two tall black dots for eyes, set wide, with no brows and usually no mouth. Hair is one blunt
silhouette. One big simple picture on the chest or back. Favourite subjects: jobs, weather, fruit
and geometry.

## 3. pastel

Airbrushes in sugar colours. Smooth fades and no hard shadow; the darkest dark is a mauve. Huge
sparkling eyes with coloured irises and no white, wide blush, a dot of a mouth. Hair is big and
fades to a second colour at the ends. Everything that can have a frill, a bow or a puff has one,
all in the outer layer. Favourite subjects: sweets, tea, clouds, dancers and small magic.

## 4. retro

Learned in an old paint program and never changed. Every pixel is the base colour made a little
lighter or darker at random, with no light direction and no hue change. A plain face: a row of
eyes, a wide mouth, sometimes a beard to the ears. Both sides mirror. Only hats, helmets and hair
use the outer layer. Dull primaries. Favourite subjects: trades, adventurers, simple monsters.

## 5. anime

Inks a cel. Each colour has one shadow, cut in hard diagonal shapes and pushed to violet, and one
small white shine. Tall eyes with a heavy upper lash and an iris that lightens downwards. Hair in
big pointed locks with a band of gloss round the crown. Crisp clean clothes with contrast trim.
Favourite subjects: school clubs, heroes, shrine and idol outfits, animal ears.

## 6. gothic

Works in pen and white ink on dark paper. Almost no colour, then one: a red ribbon, a green flame.
Shades by hatching, not blending, and catches edges with a thin pale line. Eyes are pits with a
single light in them. Pale or ashen faces, thin mouths. Lace, candles, ribs, moths. Favourite
subjects: quiet ghosts, mourners, clockwork, night animals.

## 7. plush

Sews toys. Felt pieces with a dashed stitch just inside every edge, a seam down the front, a patch
where it wore through. Button or bead eyes and embroidered mouths, big ears, sewn-on tummies, yarn
hair. Speckled fuzz instead of shading. Almost everyone is a creature, and the people are rag
dolls.

## 8. forged

Paints miniatures. Dark basecoat, then dry-brushed light on every raised edge, then dirt at the
boots. Muted earth, iron and leather. Faces have a brow shadow, a nose and cheekbones, with small
deep-set eyes. Plates have rivets and straps have buckles. Favourite subjects: smiths, knights,
sailors, trackers, old kings, mountain people. Work gear and armour, no weapons.

## 9. neon

Draws with light on black. Bodies are near-black, fading from one deep colour to another down the
figure, and the shapes are told by thin glowing lines with a halo on the pixels beside them. Eyes
are bars, rings or a whole visor of light. Favourite subjects: couriers, players, machines,
constellations and deep-sea things.

## 10. comic

Inks with a fat brush. A dark outline round every piece, loud print colours, halftone dots where
the shade goes and a white tick where the shine goes. Big white eyes with the pupils close
together, thick brows, wide grins with teeth. Oversized street clothes and enormous shoes.
Favourite subjects: skaters, bands, snacks with legs, friendly monsters.

## 11. everyday

Draws the person you'd actually play as. Clean seven-step ramps, cool in the shade and warm in the
light, rounded like a cylinder with a few long creases and no grain. Hair is combed strand by
strand with a band of shine. Clothes come in layers (tee, hoodie, jacket, scarf, bag), and what's
on top casts a shadow on what's under it. Two-pixel eyes with a white and an iris. Favourite
subjects: streetwear, school, jobs, winter coats, knights and mages, animals in good jackets.

## 12. cookie

One character in twelve outfits: a chocolate-chip cookie. The head is the same every time, with
golden dough baked darker at the rim, which stands up off the face in the outer layer. Every chip
is placed by hand, on the back, arms and legs too. Two dark eyes, toasted cheeks and a smile.
Clothes are cut simply so the cookie is what you look at.

## How many

The first ten styles have 100 skins each, 10 to 20 of them slim. everyday has 157 and cookie has 12,
all with regular arms. That's 1,169 altogether, and `check.mjs` holds every style to its numbers.
