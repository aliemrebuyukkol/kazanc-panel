# Earnings Panel (Kazanç Paneli)

[Türkçe](README.md) · **English**

A panel that shows your App Store, Unity Ads and AdMob earnings on one screen and runs only on your own Mac. Each app is a shop in a bazaar, each download a customer arriving by ferry, and each day's earnings a coin to collect.

![Customers arrive by ferry and coins above the shops are collected](docs/carsi.gif)

<sub>Every image on this page shows made-up sample data.</sub>

## What is it for?

| Your question | Where to look |
|---|---|
| How much did I earn this period? | The **Till** at the top |
| Which app earns the most? | The tallest shop |
| How many downloads, and from where? | **Where did customers come from?** |
| What changed since last period? | The arrows under the numbers and **Bazaar news** |
| Which product or subscription sold? | Click a shop's sign |

## Screens

### One app in detail
![App details](docs/dukkan-en.png)

### Choosing dates
Ready-made periods, any range from the calendar, arrows to step between periods, and comparisons. Apple keeps daily reports for about a year.

![Calendar](docs/tarih-en.png)

### Countries, ledger and badges
![Countries, shop ledger and badges](docs/defter-en.png)

### Settings
Each account has its own section and connection status. Connect, test or remove them separately.

![Settings](docs/ayarlar-en.png)

### Where do I find this?
Every box in Settings explains where to find its value, with the menu path, a sketch and steps.

![Guide](docs/rehber-en.png)

### Narrow screen
<img src="docs/telefon-en.png" width="300" alt="The bazaar on a narrow screen">

## Setup

You need Node 20 or later and nothing else.

1. Download this repository.
2. Double-click `Kazanç Paneli.command`, or run `npm start` and open http://127.0.0.1:4780.
3. Press **Connect accounts**, or **Try the sample bazaar** to look around first.

| Account | What you need |
|---|---|
| App Store Connect | Team key (`.p8`), Key ID, Issuer ID, vendor number |
| Unity Ads | Organization Core ID, Monetization Stats API key |
| AdMob | A Client ID and Client Secret from Google Cloud, then Google's permission |

Connect only the accounts you use. AdMob access is read-only.

## Mac app

<img src="docs/menu-en.png" width="320" alt="Summary from the menu bar">

Your earnings show in the menu bar; click for a summary. It keeps running after you close the window.

```bash
./mac/build.sh
```

Builds the app and installs it in `/Applications`. Requires Xcode and Node. Right-click the icon for options.

## Privacy

Settings and reports stay in `~/.kazanc-panel` on your Mac. The panel connects only to Apple, Unity, Google (if AdMob is connected) and an exchange-rate service, which receives no account details. `.p8` keys are kept out of the repository.

## Good to know

App Store earnings are estimates after Apple's commission and can differ from your payment report. Unity revenue is assumed to be in USD. AdMob amounts are the AdMob Network's estimates and exclude other networks in mediation. Collecting coins is just a game and never changes the numbers.

## License

[PolyForm Noncommercial 1.0.0](LICENSE.md) plus an additional permission. You may use, change and share it for noncommercial purposes; keep the license and copyright line when sharing. Commercial use beyond the additional permission requires consent.

**Additional permission:** You may use the panel to track the revenue of your own apps and games, even if they earn money. You may not sell the panel, make it part of a paid product or service, or run it for others for a fee.
