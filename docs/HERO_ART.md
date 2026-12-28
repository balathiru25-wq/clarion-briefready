# Hero artwork: Settling Current

A project starts as many half-formed wishes pulling in different directions. The artwork shows them becoming agreement.

Each of the 2,200 lines starts in a noise field with no shared direction. A second force, order, grows from left to right. It never pushes lines into place at once. It outweighs the noise little by little until every line rests in one of nine rows. Colour follows the same number: burnt orange where order is zero, petrol green where it is complete.

The rows are handed out by where the lines arrive, so they sort themselves without tangling. About one line in six is a stray that crosses over, because real conversations do.

The cursor is a new question. Lines bend around it, then settle again.

## Working with it

- The same seed always draws the same picture.
- Open `/?tune` to change seed, speed, lines, flow, cursor and colours. **Copy settings** gives you the values for `frontend/landing/hero/config.ts`.
- When the settings are final, delete `FlowControls.tsx` and its use in `Hero.tsx`.
- It pauses off screen, draws fewer lines on phones, and stays still when reduced motion is on.
