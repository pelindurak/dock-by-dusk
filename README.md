# Dock by Dusk

A daily ferry puzzle that runs inside a Reddit post. You run a small ferry between three ports from 6 AM to 6 PM. Every crossing is one hour and one decision: who to take, where to seat them, and where to sail next. Everyone plays the same board each day, so scores are directly comparable.

## The puzzle

- **Three ports:** Ashwake, Brinewick and Cinderfin. You can sail from any port to any other.
- **Twelve crossings:** each takes one hour, so the day runs from 6 AM to 6 PM. After the twelfth crossing, ferry service closes.
- **Six seats:** three rows, with a window seat and an aisle seat in each. The snack kiosk is at the front, by row 1.
- **Port queues** start with eight passengers each and hold up to ten each. After every crossing, six or seven new passengers arrive across the three ports in total. They join only where there is room. These rules also apply when you replay earlier daily puzzles.
- **One destination and one wish per passenger:**
  - **Window:** wants a window seat.
  - **Aisle:** wants an aisle seat.
  - **Kiosk:** wants to sit in row 1, by the kiosk.
  - **Friend:** wants to ride with a named passenger. Any seat works, as long as the friend is aboard too. Friends arrive as a pair, and a pair only joins a queue if there is room for both.

## Scoring

- A delivery pays **$5**. If the passenger's wish was met on the way, it pays **$8**.
- A wish is checked each time the ferry leaves a port. Once it is met, it stays met for the rest of that passenger's trip. A passenger who rides several crossings can start in any seat and be moved to a better one at a stop. A passenger who rides one crossing has to be seated right before you sail.
- Passengers still aboard when service closes pay nothing. Leaving people on the quay is free.
- With six seats and twelve crossings, you can't carry everyone. The score comes from choosing which passengers to take and how to route and seat them.

## Playing a round

Look for the sign with the passenger’s destination. Riders stand in staggered spots on the quay beneath each sign and keep their places while you board other riders. On phones, the waiting areas sit inside the ropes and stay in view in portrait and landscape.

1. At each port, tap a passenger, then an empty seat, to board them. Tap two seats to move or swap passengers. You can put a passenger you just boarded back on the quay.
2. Choose the next port. The Ports panel shows who is waiting at the other two ports and previews arrivals over the next two crossings.
3. Sail. There is no undo after sailing.

A short tutorial with five passengers covers each wish type. You can replay it any time from the main menu.

## Daily puzzle and weekly scores

- A new puzzle starts at 00:00 UTC. Everyone gets the same passengers in the same order.
- You can play as many times as you like. Your best score for the day counts.
- Weeks run Monday to Sunday, UTC. Your weekly total is the sum of your best score on each day. You can still play earlier days of the current week to catch up.
- There is a daily and a weekly leaderboard. Ties go to whoever submitted first.
- Scores are checked by the server, which replays your moves on the same board.
- Your user flair in the subreddit shows your score, as `Today N · Week N`, and updates when your best improves.
- After a round you can copy a share line such as `Dock by Dusk #12 · $74`, or post it as a comment on the game post.

## Accessibility

- Every control is a button with a text label, and passengers' wishes and destinations are read out to screen readers.
- Wishes are shown with an icon and a check mark when met, not by colour alone.
- The sailing animation is skipped if your device is set to reduce motion.

## Built with

[Devvit Web](https://developers.reddit.com/docs) and TypeScript.

## License

BSD-3-Clause. See [LICENSE](LICENSE). The Nunito font is licensed under the SIL Open Font License 1.1.
