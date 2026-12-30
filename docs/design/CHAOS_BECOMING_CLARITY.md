# Chaos becoming clarity

The one idea behind every drawing and movement in Brief Ready.

A client's message is a sheet of ruled lines that somebody tore up and threw in the air. Nothing in it is random: every fragment was once part of a sentence and still belongs on a certain line. The algorithm knows each fragment's place from the start. What the visitor sees is how far each one has come home.

**Two poses, one number.** Every fragment is given two poses by a seeded generator. In the first it drifts in a slow flow field, turned by smooth noise, at a depth of its own. In the second it lies on its line on a sheet of paper, level with its neighbours. A single number, clarity, moves it between them. No fragment is ever created or removed on the way.

**Clarity spreads.** It runs from the loose edge of the picture to the sheet, so the picture always holds the whole story: confusion on one side, a readable page on the other. The pointer carries clarity with it. Fragments near it turn level, and fall back into the drift when it leaves. Scrolling away raises clarity everywhere.

**Three materials.** Cream fragments are ordinary words. Lavender ones are the client's exact words, the same lavender that marks quotes in the app. Coral ones are the misunderstandings, and they are the last to settle.

**Quiet by rule.** Text always sits on calm ground, so fragments thin out behind the headline. The canvas stops when it leaves the screen, when the tab is hidden and when the visitor prefers reduced motion. Then one composed still is drawn.

The parameters (seed, density, speed, colour, movement, pointer influence) can be tried at `/art` while the site runs with `npm run dev`. The page does not exist in the published site.
