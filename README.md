# Swell

A simulated sea you can steer an old wooden boat through. The waves, boat, camera, shaders and sound are written in [Blood](https://blood-lang.org/) and run in the browser as WebAssembly. No Three.js, no engine and no downloaded art.

## Run it

You need Blood 0.0.22, a WebAssembly linker (`wasm-ld`) and Python 3.

```sh
./build.sh
python3 -m http.server 8141 --directory dist
```

Open http://localhost:8141.

Arrow keys or WASD drive. Drag to look, scroll to zoom, click the water to splash. H hides the controls and M mutes.

## How the water works

**Open sea.** The wind sets how much energy each size of wave carries, using a spectrum measured at sea (JONSWAP). Three tiles, 1024 m, 143 m and 19 m wide, hold 196,608 wave slots and share the sizes between them. Each wave moves at its own speed: long waves outrun short ones. Fourier transforms turn them into a surface every frame.

**Wake and splashes.** A 128 m patch around the boat follows the same speed law. The hull presses on the water, and the V-shaped wake appears by itself. The boat floats on the same surface you see, its own waves included.

**Boat.** The hull is filled with small blocks. Each block below the surface pushes up with the weight of the water it displaces.

**Materials.** The wood grain, chipped paint, rust, rope and canvas are all computed at start-up. Paint wears first at seams, nails weep rust, and weed grows at the waterline.

**Rescue.** Press "Start the rescue". People are in the water, firing red flares, and the ring round each marker is the warmth they have left. Come alongside under 8 knots and hold there until they climb aboard. There are five calls, each in worse weather than the last.

**Engine.** A slow three-cylinder diesel. Each firing makes one thump in the sound and one puff from the exhaust. Smoke is blackest when the engine pulls hard at low speed, then rises and drifts with the wind.

**Foam.** Water breaks where the surface folds. The limits are set so foam covers about as much sea as ships have recorded (Monahan, 1980).

**Mist.** A thin layer of fog follows the waves and drifts with the wind. Sunlight passes through it, and the boat casts its shadow into it.

**Light.** Sunlight is scattered through a model of the air. The sea reflects that sky, absorbs red light first, and glows where the sun shines through a crest.

## Tests

```sh
bun tests/waves.mjs   # wave height, speed, slope and crest shape against theory
bun tests/wake.mjs    # ring speed and the Kelvin wake angle
bun tests/boat.mjs    # floating, steering, self-righting, a gale
bun tests/seat.mjs    # the water always meets the hull
bun tests/rescue.mjs 0  # a robot skipper plays call 1 (0 to 4)
bun tests/jump.mjs  # sudden weather changes do not throw the boat
bun tests/engine.mjs  # smoke follows load and wind
bun tests/sound.mjs   # clean sound at every setting
bun tests/perf.mjs    # time per step
```

## Limits

- Waves do not curl over into tubes. The surface is a sheet that can sharpen and fold, not a volume of water.
- It is deep water with no coast, so nothing shoals or breaks on a beach.
- Waves are first order. Real crests are slightly taller than troughs are deep, and these are not.
