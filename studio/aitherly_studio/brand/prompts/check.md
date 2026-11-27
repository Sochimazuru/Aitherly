You are checking an illustration for a channel's character sheet.

Expected: {expect}

The first attached image is the one to check. The others are references: the channel's style references{front_note}.

Answer with ONLY a JSON object:
{{"same_character": true|false, "style_match": 1-5, "major": ["..."], "minor": ["..."]}}
- same_character: true if a viewer would instantly recognise it as the same character as the front-view reference
  (body shape, colours, signature details). True when there is no front-view reference and it matches the description.
- style_match: 5 = indistinguishable from the style references (palette, outline weight, flat shapes); 1 = unrelated.
- major: ONLY problems a viewer would notice at a glance and that make the image unusable: a different-looking
  character, extra or missing limbs, a warped face, text or letters, more than one character, a cut-off body, a busy
  background, or clearly the wrong shot (e.g. asked for a back view, got a front view). Empty list if none.
- minor: small details worth noting but fine to use: an accessory on the other side, a slightly different reflection,
  a pose that is a bit subtle, a close-up drawn a little wider. Never put these under major.
