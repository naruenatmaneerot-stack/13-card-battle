# 13 CARD BATTLE — Online starter

## Deploy on Render
1. Upload all files in this ZIP to the root of your GitHub repository, preserving `public/index.html`.
2. In Render choose **New Web Service** and connect this repository.
3. Runtime: Node. Build Command: `npm install`. Start Command: `npm start`.
4. Deploy. Render will provide the public URL.

## Included
- Room creation and 5-character room code; join by code.
- 2–6 players, host starts the game.
- 156-card deck (13 symbols × ranks 1–12), shuffle and deal 7 cards each.
- Private hand sent only to each player's connection.
- Basic turn order, play-card and pass actions.

## Not finished
This is an online starter prototype, not the complete game rules. Card legality, draw rules, win conditions, reconnect recovery, and the actual effects of the five skill cards still need to be finalized and implemented.
