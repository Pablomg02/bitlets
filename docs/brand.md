# The logo

![The logo, the symbol and the icon on a light and a dark background](images/brand.svg)

The name in white letters, with a bit for the dot of the i. The symbol is that bit alone. It is the cube of the game in its first colour,
taken from the same model people play with.

| File in `packages/client/public/brand` | For |
|---|---|
| `logo.svg` | The name. Wherever there is room for it |
| `symbol.svg` | The bit alone, from 64 px |
| `icon.svg` | The bit with bigger eyes, for the tab of the browser and anything smaller than 64 px |
| `icon-192.png`, `icon-512.png`, `apple-touch-icon.png` | The bit on a sunset, for the screen of a phone, which cuts the corners |
| `share.jpg` | What people see when a link to the website is shared, 1200 x 630 |

## Using it

- It has its own dark edge, so it works on any background. On a dark one the edge disappears, which is fine.
- Do not change its colours or the letters, stretch it, or put it in a circle: it must not look like a coin.
- In text the name is written Bitlets.

## Changing it

The drawing is in `packages/site/tools/emblem.ts`. This makes every file again:

```bash
CHROME=/path/to/chrome npx tsx packages/site/tools/brand.ts
```

The [posters](site.md) use the same logo, so draw them again too. If the model of the cube or its colour changes, a test says that the logo
is out of date.

The letters come from Titan One, by Rodrigo Fuenzalida, under the SIL Open Font License. The logo has the
[license of the other assets](../LICENSE-ASSETS.md).
