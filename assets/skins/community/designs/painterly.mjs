// Style 1, painterly: every character is its own drawing, a file for each theme.
import first from "./painterly/01-first.mjs";
import winter from "./painterly/02-winter.mjs";
import street from "./painterly/03-street.mjs";
import school from "./painterly/04-school.mjs";
import alt from "./painterly/05-alt.mjs";
import fantasy from "./painterly/06-fantasy.mjs";
import scifi from "./painterly/07-scifi.mjs";
import animals from "./painterly/08-animals.mjs";
import outdoors from "./painterly/09-outdoors.mjs";
import heritage from "./painterly/10-heritage.mjs";
import { Skin } from "./painterly/kit.mjs";

export default [
  ...first,
  ...winter,
  ...street,
  ...school,
  ...alt,
  ...fantasy,
  ...scifi,
  ...animals,
  ...outdoors,
  ...heritage,
].map(({ draw, ...design }) => ({
  ...design,
  paint() {
    const s = new Skin(design.id, design.model);
    draw(s);
    return s.finish().rgba();
  },
}));
