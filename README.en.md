# Earnings Panel (Kazanç Paneli)

[Türkçe](README.md) · **English**

A panel that shows your App Store and Unity Ads earnings on one screen and runs only on your own Mac. Each app is a shop in a bazaar, each download a customer arriving by ferry, and each day's earnings a coin to collect.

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

### Countries, ledger and badges
![Countries, shop ledger and badges](docs/defter-en.png)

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

## Privacy

Settings and reports stay in `~/.kazanc-panel` on your Mac. The panel connects only to Apple, Unity and an exchange-rate service, which receives no account details. `.p8` keys are kept out of the repository.

## Good to know

App Store earnings are estimates after Apple's commission and can differ from your payment report. Unity revenue is assumed to be in USD. Collecting coins is just a game and never changes the numbers.
