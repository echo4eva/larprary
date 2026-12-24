# Larprary

<p align="center"><img src="media/logo.svg" width="360" alt="larprary"></p>

<h3 align="center">your sea of information</h3>

larprary is a plugin for [Obsidian](https://obsidian.md). save links, posts, pics, vids, and stuff.

[try it out before u install](https://larprary.echo4eva.com)

![wall](media/wall.jpg)

## who is this for

- internet surfers
- media hoarders
- pinterest inspo girlies
- larpers
- ipad kids
- researchers
- obsidian power users

## what it can hold

| you save | you get |
| :-- | :-- |
| an article | thumbnail and metadata stuff |
| a picture, vid, pdf/epub | the file on your device, should work great with obsidian sync and similar |
| a post from social media | its picture and contents |
| links scattered in your vault | a way to review/categorize them! |

works with instagram, x, threads, bluesky, reddit, pixiv, tiktok, pinterest and youtube.

## what you can do with it

- view it all in a table like zotero, or a wall/board like pinterest
- categorize your stuff
- search and filter
- open things in obsidian's own browser/reader on desktop
- highlight and take notes on pdfs, epubs and web pages (mostly a desktop thing)
- import bookmarks, export to zotero
- use the same larprary on any desktop, tablet or phone that has sync

## pics

wall

![wall on a computer](media/wall-desktop.jpg)

table

![table](media/table.jpg)

epub reader

![epub reader](media/reader.jpg)

ipad

![ipad](media/ipad.jpg)

phone

<p align="center">
<img src="media/phone.jpg" width="31%" alt="phone wall">
<img src="media/phone-open.jpg" width="31%" alt="phone details">
<img src="media/phone-table.jpg" width="31%" alt="phone table">
</p>

## install

needs Obsidian 1.13 or newer.

go to **Settings → Community plugins → Browse** in Obsidian, search for larprary, install it and enable it. or press **Add to Obsidian** on [its page](https://community.obsidian.md/plugins/larprary).

<details>
<summary>by hand</summary>

put `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/echo4eva/larprary/releases/latest) in `<your vault>/.obsidian/plugins/larprary/`, then turn on **Larprary** in **Settings → Community plugins**. you have to update it yourself.

</details>

## how to save stuff

- **computer:** copy a link and press **Clip URL**, or drop a link or file on it
- **phone/tablet:** press **Clip URL** and paste the link
- **obsidian web clipper:** save to your clippings folder

<details>
<summary>iphone/ipad share button</summary>

make a shortcut in the Shortcuts app:

1. turn on **Show in Share Sheet** and let it receive URLs
2. add **Get URLs from Input**
3. add **URL Encode**
4. add **Open URLs** with `obsidian://larprary?url=` and then the encoded text

</details>

## videos

turn on **Download videos** in the settings. youtube and some other sites also need [yt-dlp](https://github.com/yt-dlp/yt-dlp) and [ffmpeg](https://ffmpeg.org) on your computer. get them in **Settings → Larprary → Video tools**, or:

```bash
# mac
brew install yt-dlp ffmpeg

# windows
winget install yt-dlp.yt-dlp
winget install Gyan.FFmpeg

# linux
sudo apt install yt-dlp ffmpeg
```

phones can't run them. your computer downloads those videos next time you open Obsidian on it.

## your stuff is yours

everything stays in your vault. no account, no tracking.

- it connects to the sites you save from. x posts go through `api.fxtwitter.com`, and tiktoks go through `www.tnktok.com` if tiktok blocks the download. **Use community media resolvers** turns both off
- ai descriptions are off by default. they send the item to Anthropic, OpenAI or Claude Code, whichever you pick
- outside your vault it only runs yt-dlp, ffmpeg and Claude Code. the install button runs Homebrew or winget

more in [PRIVACY.md](PRIVACY.md).

## nerd stuff

<details>
<summary>folders</summary>

notes go in `Clippings`, media in `Attachments/Clippings`. you can change both in the settings.

categories are a `grid` property and subcategories are a `folder` property. if you want real folders, turn on **Categories follow folders**:

```
Clippings/                     inbox
Clippings/Payments/            category
Clippings/Payments/Checkout/   subcategory
```

</details>

<details>
<summary>domain rules</summary>

put these in the settings to categorize by site:

```
dribbble.com        categories: inspiration
*.behance.net       categories: portfolio, categories: branding
github.com          categories: code
```

</details>

<details>
<summary>bin/inspo</summary>

prints a category as text. needs Node.

```bash
bin/inspo ~/my-vault --board inspiration --limit 12
bin/inspo ~/my-vault --board inspiration --json
```

add a `take` property to a note to say what you like about it. it shows on the card too.

</details>

## license

[GPL 3](LICENSE). changed version of [Goko](https://github.com/artem-levchenko/obsidian-goko) by Artem Levchenko, which began as Oriko by Trevor Tarakjian. see [NOTICE](NOTICE).

[report a bug](https://github.com/echo4eva/larprary/issues/new)
