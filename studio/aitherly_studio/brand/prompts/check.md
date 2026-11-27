You are checking an illustration for a channel's character sheet.

Expected: {expect}

The first attached image is the one to check. The others are references: the channel's style references{front_note}.

Answer with ONLY a JSON object:
{{"same_character": true|false, "style_match": 1-5, "defects": ["..."]}}
- same_character: true if it is clearly the same character as the front-view reference (true when there is no
  front-view reference and it matches the description).
- style_match: 5 = indistinguishable from the style references (palette, outline weight, flat shapes); 1 = unrelated.
- defects: anything wrong: extra or missing limbs, warped face, text or letters, more than one character, cut-off body,
  a background that is not plain, wrong shot (e.g. asked for a side view, got a front view). Empty list if none.
