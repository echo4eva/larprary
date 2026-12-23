<p align="center"><img src="media/logo.svg" width="360" alt="larprary"></p>

<h3 align="center">your sea of information</h3>

larprary is a plugin for [Obsidian](https://obsidian.md). save links, posts, pics, vids, and stuff.

every one is a normal note in your vault, with its pictures on your own device.

![the wall, with one thing clicked open](media/wall.jpg)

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
| an article | thumbnail and metadata stuff, plus the words |
| a picture, vid, pdf/epub | the file on your device, should work great with obsidian sync and similar |
| a post from social media | its picture and contents |
| links scattered in your vault | a way to review/categorize them! |

social media means instagram, x, threads, bluesky, reddit, pixiv, tiktok, pinterest and youtube.

## what you can do with it

- view it all in a table like zotero, or a wall/board like pinterest
- categorize your stuff
- search and filter
- open things in obsidian's own browser/reader on desktop
- highlight and take notes on pdfs, epubs and web pages (mostly a desktop thing)
- import a pile of links or your bookmarks, and export to markdown, csv or zotero
- use the same larprary on any desktop, tablet or phone that has sync

## pics

click anything and its details open right there. this is the table:

![the table, with one book clicked open](media/table.jpg)

reading a book, with your highlights and notes on the side:

![a book open next to its highlights and notes](media/reader.jpg)

ipad:

![the wall on an ipad, with one thing tapped open](media/ipad.jpg)

phone:

<p align="center">
<img src="media/phone.jpg" width="31%" alt="the wall on a phone">
<img src="media/phone-open.jpg" width="31%" alt="one thing tapped open on a phone">
<img src="media/phone-table.jpg" width="31%" alt="the table on a phone">
</p>

## install

you need Obsidian 1.13 or newer.

1. in Obsidian, go to **Settings → Community plugins → Browse** and get **BRAT**. it installs plugins straight from github
2. in **Settings → BRAT**, press **Add beta plugin** and paste `echo4eva/larprary`
3. that's it, updates come on their own

<details>
<summary>or do it by hand</summary>

put `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/echo4eva/larprary/releases/latest) in `<your vault>/.obsidian/plugins/larprary/`, then turn on **Larprary** in **Settings → Community plugins**.

</details>

## saving stuff

- **computer:** copy a link and press **Clip URL**, or drop a link or file onto larprary
- **phone or tablet:** press **Clip URL** and paste the link
- **obsidian web clipper:** anything it puts in your clippings folder shows up

<details>
<summary>save from the share button on iphone/ipad</summary>

in the Shortcuts app, make a shortcut called **Save to Larprary**:

1. turn on **Show in Share Sheet** and let it receive URLs
2. add **Get URLs from Input**
3. add **URL Encode** on the result
4. add **Open URLs** with `obsidian://larprary?url=` followed by the encoded text

**Shared links go to** in the settings picks the category.

</details>

## downloading videos

turn on **Download videos** in the settings. a lot of sites, like youtube, also need two free programs on your computer, [yt-dlp](https://github.com/yt-dlp/yt-dlp) and [ffmpeg](https://ffmpeg.org). **Settings → Larprary → Video tools** can install them for you with Homebrew or winget.

phones can't run those. a video you save there keeps its picture, and your computer downloads the rest.

## your stuff is yours

no account, no server, no tracking.

- it goes online to the sites you save from, `api.fxtwitter.com` for x posts, and `www.tnktok.com` when tiktok says no. **Use community media resolvers** turns those last two off
- ai descriptions are off unless you set them up. then the thing you saved goes to the one you picked: Anthropic, OpenAI, or Claude Code on your computer
- the only programs it runs are yt-dlp, ffmpeg and Claude Code if you have them, and Homebrew or winget when you press install

the whole thing is in [PRIVACY.md](PRIVACY.md).

## nerd stuff

<details>
<summary>where the files go</summary>

notes go in `Clippings` and media in `Attachments/Clippings`. you can change both in the settings, but that doesn't move what's already there.

a category is a `grid` property in the note, and a subcategory is a `folder` property. want real folders? turn on **Categories follow folders**:

```
Clippings/                     the inbox
Clippings/Payments/            a category
Clippings/Payments/Checkout/   a subcategory
```

then moving an item moves its note, and the other way around. **Move clippings into category folders** moves the ones you already have.

</details>

<details>
<summary>sort sites automatically</summary>

domain rules in the settings give everything from a site the same properties:

```
dribbble.com        categories: inspiration
*.behance.net       categories: portfolio, categories: branding
github.com          categories: code
```

</details>

<details>
<summary>get the video tools yourself</summary>

```bash
# mac
brew install yt-dlp ffmpeg

# windows
winget install yt-dlp.yt-dlp
winget install Gyan.FFmpeg

# linux
sudo apt install yt-dlp ffmpeg
```

</details>

<details>
<summary>print a category as text</summary>

for scripts. a `take` property says what to borrow from a reference, and shows on its card on the wall:

```yaml
grid: inspiration
take: Bold flat shapes, one accent color, no gradients
```

`bin/inspo` only needs Node:

```bash
bin/inspo ~/my-vault --board inspiration --limit 12
bin/inspo ~/my-vault --board inspiration --json
```

</details>

## license

free software under the [GPL, version 3](LICENSE). larprary is a changed version of [Goko](https://github.com/artem-levchenko/obsidian-goko) by Artem Levchenko, which began as Oriko by Trevor Tarakjian. the full notices are in [NOTICE](NOTICE).

something broken? [tell me](https://github.com/echo4eva/larprary/issues/new).
