# Brand Standings

Brand Standings is a mobile-first prototype built for the Jammie track at The Next Bet Pune by The Cooked Ones. Paste a brand website or an Instagram Reel link to see a sample sector ranking, then challenge another founder to try it. The prototype requires no account.

[Try the live demo](https://jammie-brand-standings.rambo-5697.chatgpt.site/)

## Screenshots

![Brand Standings landing page with website and Reel input](screenshots/landing.png)

![Gully Labs sample result with scores and anonymous comparison rows](screenshots/result.png)

## Run locally

Use Node.js 22.13 or newer. The app has no package dependencies and uses Node's bundled SQLite.

```sh
npm start
```

Open [localhost:4173](http://localhost:4173) and select **Try a sample** to see the Gully Labs result. Run `npm test` for the ranking, input, and sector lookup tests. To try the app from a phone on the same network, start it with `HOST=0.0.0.0 npm start` and open the computer's LAN address on port 4173.

## How standings work

- **Website links.** Known domains use the sample catalogue. For other sites, the server reads public homepage metadata to infer the sector. An optional OpenAI integration can identify a brand name or help classify an unclear sector. Links with insufficient sector evidence receive a labelled **General** comparison.
- **Instagram Reels.** Links that contain a known brand handle resolve through the catalogue. With Instagram credentials configured, the server can also match a Reel among the connected professional account's 50 most recent media items. Other Reel links may receive a **General** comparison.
- **Sample rankings.** The same brand key and sector produce the same rank from 10 through 20. Four anonymous rows show nearby sample scores, using same-sector catalogue entries where available and baseline scores for the other rows. The gap shows the smallest whole percentage increase in sample score needed to pass the preceding row. The percentile caption assumes a leaderboard of 100 positions. All ranks and scores are illustrative and use a seeded calculation.

## Sharing and measurement

The result page previews a personalized 1080 × 1920 Story PNG and offers downloads for Stories and the 1080 × 1350 feed format. The share button uses the device share sheet when it supports image files and otherwise downloads the Story PNG. Founders can also send a WhatsApp challenge or copy the challenge link for a Story sticker. Challenge links open the entry page with `?ref=share` so recipients can try their own brand.

The local Node server stores aggregate totals in `data/counts.sqlite`. The live demo uses ChatGPT Sites Workers and D1 for those totals. Run `npm run counts` to read local counters for results shown, share actions, referred visits, and Jammie waitlist clicks. Totals can include repeat actions. Confirmed waitlist signups are measured by Jammie. The waitlist campaign is tagged `brand-standings`.

Ranking requests send the submitted link to the server. The event database stores only event names and totals. Share card images are generated in the browser. Optional integrations send public homepage metadata to OpenAI, query the connected account's recent media from Instagram, or report events to Umami.

## Configuration

All variables are optional for local use. Provide credentials only to the server process.

| Variable | Purpose |
| --- | --- |
| `HOST` | Listen address. Defaults to `127.0.0.1`. |
| `PORT` | Listen port. Defaults to `4173`. |
| `DATA_DIR` | Writable SQLite directory. Defaults to `./data`. Set a persistent path when hosting the Node app. |
| `PUBLIC_ORIGIN` | Public HTTPS origin for absolute social preview URLs when hosting the Node app. |
| `OPENAI_API_KEY` | Enables optional brand and sector classification from public homepage metadata. |
| `INSTAGRAM_USER_ID` | ID of the connected Instagram professional account. Used with `INSTAGRAM_ACCESS_TOKEN`. |
| `INSTAGRAM_ACCESS_TOKEN` | Enables the lookup of recent media for the configured account. |
| `UMAMI_WEBSITE_ID` | Enables the optional Umami Cloud tracker in the Node app. |
