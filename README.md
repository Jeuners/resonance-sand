# resonance-sand

A free portfolio / profile template where **sand arranges itself into patterns under vibration** (Chladni figures), with a generated sound layer and gemstone accents. Hold the stone to make the sand sing, scroll to change the pattern, move the pointer to stir it.

No build step, no framework, no CDN: static HTML, CSS and ES modules, with three.js included locally.

- 65,000 sand grains simulated on the GPU (16,000 on small screens, up to 147,000 on strong GPUs)
- Sound made from note events in the browser (drone, a soft "om" voice, glass bells in A minor pentatonic). No audio files. Never plays without a click.
- A settings panel (press `P`) to tune the sand live and save it in the visitor's browser
- Accessible by default: real HTML content, skip link, visible focus, `prefers-reduced-motion` respected, a "Rest" switch that stops all movement
- Works under any sub-folder, because all paths are relative

## Quick start

```sh
git clone https://github.com/Jeuners/resonance-sand.git
cd resonance-sand
./serve.sh            # or: cd site && python3 -m http.server 9871
# open http://127.0.0.1:9871
```

Any static host works (Cloudflare Pages, GitHub Pages, Netlify, your own server). Upload the `site/` folder.

## Make it yours

1. **Text and links:** edit `site/index.html`. Every `<section data-mode="n,m">` chooses the vibration pattern shown while it is in view (two integers from 1 to 12, try `3,5`, `4,7`, `6,6`).
2. **Switches:** `site/config.js` turns the intro, the settings panel and the sound button on or off and sets the default sand colour.
3. **Look:** the CSS variables at the top of `site/css/base.css` (colours, font stack, spacing). To use a web font, add it to `site/css/` and set `--serif`.
4. **Sand colours:** add a palette to `PALETTES` in `site/js/sand.js` (dark, mid, light).
5. **Sound:** the constants at the top of `site/js/audio.js` set the root note, scale and tempo.
6. **Gems:** change the `--gem` colour on each `<li class="work">`, or swap the `#gem` symbol for your own SVG.

## Controls

| Input | Effect |
|---|---|
| Hold the stone or the space bar | Intro: makes the sand vibrate until the pattern forms |
| Scroll | The pattern changes per section; scrolling fast shakes the sand |
| Pointer | Stirs the sand locally (not on touch screens, so scrolling stays free) |
| `1` to `6` | Jump to a preset pattern |
| `P` | Show or hide the settings panel |
| Sound button | Starts or stops the generated sound |
| Rest button | Stops all movement and the bells |

URL options for testing: `?skip` skips the intro, `?panel` opens the panel, `?sound` starts sound (only where autoplay is allowed).

## How it works

Each grain jumps randomly. The jump size is proportional to the absolute value of a Chladni field `f(x,y) = cos(nπx)·cos(mπy) − cos(mπx)·cos(nπy)`, so grains keep moving until they land on a node line where the field is zero, and they stay there. Changing `(n, m)` cross-fades the field and the sand rearranges. The simulation is a ping-pong float texture in `GPUComputationRenderer`, drawn as points.

## Structure

```
site/
  index.html        content
  config.js         switches
  css/base.css      theme and layout
  js/main.js        intro, scrolling, pointer, loop
  js/sand.js        GPU sand simulation
  js/audio.js       WebAudio sound from note events
  js/panel.js       settings panel
  vendor/           three.js (MIT) and GPUComputationRenderer, pinned
  postprocessing/   Pass.js, needed by GPUComputationRenderer
```

## Browser support

Current Chrome, Edge, Safari and Firefox with WebGL2. Without WebGL the page shows a static background and all content stays readable.

## Credits

- Built with [three.js](https://threejs.org) (MIT, see `site/vendor/three.LICENSE`).
- The idea of a hold-to-start intro over an interactive background was inspired by the starfield profile of kobinlab.com. No code or text was taken from it.

## Author

Made by H.G.O. Dillenberg · [dillenberg.net](https://dillenberg.net) · [@Jeuner on X](https://x.com/Jeuner)

## License

MIT, see `LICENSE`. Use it, change it, ship it. A link back is appreciated, not required.
