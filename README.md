# Larprary

An Obsidian plugin that keeps the links, posts, pictures, videos, PDFs and
EPUBs you save, in a table or on a wall. Each one is a plain Markdown note in
your vault, with its pictures on your own disk.

It needs Obsidian 1.13 or newer, on desktop or mobile.

- [Install](#install)
- [Save something](#save-something)
- [Table and wall](#table-and-wall)
- [Categories and subcategories](#categories-and-subcategories)
- [Search and filters](#search-and-filters)
- [Reading and quotes](#reading-and-quotes)
- [Import and export](#import-and-export)
- [A category of references](#a-category-of-references)
- [AI descriptions](#ai-descriptions)
- [Optional tools](#optional-tools)
- [Privacy](#privacy)

## Install

With [BRAT](https://github.com/TfTHacker/obsidian42-brat), updates arrive on
their own. In **Settings → BRAT**, choose **Add beta plugin** and enter:

```
echo4eva/larprary
```

By hand, download `main.js`, `manifest.json` and `styles.css` from the
[latest release](https://github.com/echo4eva/larprary/releases/latest) and put
them in:

```
<your vault>/.obsidian/plugins/larprary/
```

Then turn on **Larprary** under **Settings → Community plugins**.

The first launch opens Larprary, with a short guide in a tab behind it. **Open
guide** in the command palette brings the guide back.

## Save something

On a computer, copy a link and press **Clip URL**, paste it into Larprary, or
drop a link or a file onto it. On a phone or a tablet, **Clip URL** opens a
window to paste the link into, with a category and tags if you want them.

Larprary reads the page, downloads its pictures, and writes a note into your
clippings folder.

| You save | You get |
| :-- | :-- |
| An article or product page | Its preview image, title, author and date, plus the article's own text |
| A picture, video, PDF or EPUB | The file itself, as its own item |
| An Instagram, X, Threads, Bluesky, Reddit or pixiv post | The post's pictures |
| A TikTok | Its cover, caption and author |
| A Pinterest pin | Its picture |
| A YouTube video | Its cover and a link to watch it |
| Something already saved | The item you already have |

Videos keep only their picture until you turn on **Download videos** in the
settings. Some sites also need the [optional tools](#optional-tools).

### From a phone's share sheet

Larprary answers `obsidian://larprary?url=…`, so an iOS Shortcut can save from any
app. In the Shortcuts app, make one named **Save to Larprary**:

1. Turn on **Show in Share Sheet** and let it receive URLs.
2. Add **Get URLs from Input**.
3. Add **URL Encode** on the result.
4. Add **Open URLs** with `obsidian://larprary?url=` followed by the encoded text.

Text around the link is fine. **Shared links go to** in the settings picks the
category.

### With the Obsidian Web Clipper

Every note in the clippings folder is an item, so notes from the Web Clipper
appear as they are. **Export Web Clipper template** in a category's menu makes
a template that files into that category.

### Where the files are

Notes go into `Clippings` and media into `Attachments/Clippings`. Both can be
changed under **Settings → Larprary → Clippings**. Changing a folder does not
move what is already there.

## Table and wall

**Table** and **Wall** show the same items. The table has columns you can
hide, reorder and sort by. The wall shows each item as its own picture, at its
own proportions; **Display** sets the tile size, the order and what the cards
show.

Click or tap an item to open its details in place. There you can change the title,
status, category and tags, and add notes and quotes.

A status says where you are with an item: **Unread**, **Reading**, **Seen**,
**Done** or **Reference**. The buttons above the items show one status at a
time.

**Keyboard shortcuts** in the **⋯** menu lists the keys. Larprary binds no
hotkeys of its own in Obsidian; you can add them under **Settings → Hotkeys**.

## Categories and subcategories

The sidebar lists your categories, with their subcategories and counts. The
**+** under them makes a new one. A category's menu renames it, changes its
icon and color, adds a subcategory or deletes it. On a phone, the button at the
top left opens the sidebar.

Items without a category are in **Inbox**. File one with **Move to category**
in its menu, or drag it onto a category.

**From vault**, in the same sidebar, lists the links found in your other notes,
ready to save.

A category is a `grid` property in the item's note, and a subcategory is a
`folder` property. If you would rather have real folders, turn on **Categories
follow folders**:

```
Clippings/                     the inbox
Clippings/Payments/            a category
Clippings/Payments/Checkout/   a subcategory
```

Moving an item then moves its note, and moving the note moves the item. Turning
it on moves nothing by itself; **Move clippings into category folders** does.

### Domain rules

Rules in the settings give every item from a site the same properties:

```
dribbble.com        categories: inspiration
*.behance.net       categories: portfolio, categories: branding
github.com          categories: code
```

## Search and filters

The search field looks through titles, tags, authors, descriptions, notes,
quotes and the text of articles and PDFs. Every word has to match. A word of
four letters or fewer counts only at the start of a word, so `cat` does not
find modification.

**Filter** narrows by tag, category, status and more. **Save view** keeps the
filter in the sidebar.

## Reading and quotes

PDFs open in Obsidian's own viewer and EPUBs in Larprary's reader. On a
computer, web pages can open in Obsidian's Web Viewer. All three have a sidebar
for notes and quotes: select text and press **Highlight** to keep it, or press
**Note** to write your own.

Quotes and notes are saved in the item's note, under `## Quotes` and
`## Notes`. Larprary also keeps how far you have read.

## Import and export

The **⋯** menu has both. **Import links…** takes pasted links or a bookmarks,
CSV or text file. **Export Larprary…** makes Markdown, CSV, BibTeX or CSL JSON
for Zotero.

## A category of references

Design references are kept for what they show. A `take` property says what to
borrow from one, and it stays along the bottom of its card on the wall:

```yaml
grid: inspiration
take: Bold flat shapes, one accent color, no gradients
```

`bin/inspo` prints a category as text, so a script can read it. It needs Node
and nothing else:

```bash
bin/inspo ~/my-vault --board inspiration --limit 12
bin/inspo ~/my-vault --board inspiration --json
```

## AI descriptions

Off until you pick a provider. Larprary can then write a summary and categories
into an item's properties, which you can edit or delete.

| Provider | What it needs |
| :-- | :-- |
| Anthropic | Your own API key |
| OpenAI | Your own API key |
| Claude Code | The program already on your computer |

A key is kept in Obsidian's keychain on that device. It is not written into
your notes or the plugin's settings, and does not sync.

## Optional tools

Two programs let a computer save more videos. Larprary finds them on its own,
and **Install** under **Settings → Larprary → Video tools** gets them with
Homebrew on a Mac or winget on Windows.

| Tool | Without it | With it |
| :-- | :-- | :-- |
| [yt-dlp](https://github.com/yt-dlp/yt-dlp) | Videos from sites like YouTube keep a cover image | The video file, when **Download videos** is on |
| [ffmpeg](https://ffmpeg.org) | A video Obsidian cannot play has no picture | A still from it |

```bash
# macOS
brew install yt-dlp ffmpeg

# Windows
winget install yt-dlp.yt-dlp
winget install Gyan.FFmpeg

# Linux
sudo apt install yt-dlp ffmpeg
```

Phones and tablets cannot run either. A video saved there keeps its picture,
and a computer that opens the same vault downloads the rest.

## Privacy

Larprary has no server, analytics or telemetry. It connects to the sites you
clip, to `api.fxtwitter.com` for posts on X, to `www.tnktok.com` when TikTok
refuses a video, and to an AI provider if you set one up. **Use community media
resolvers** in the settings turns those two off.

Outside your vault, it only runs programs already on your computer: `yt-dlp`,
`ffmpeg`, and Claude Code if you pick it. **Install** runs Homebrew or winget,
and only when you press it. Phones and tablets run none of these.

The full policy is in [PRIVACY.md](PRIVACY.md).

## License

Larprary is free software under the GNU General Public License v3.0. See
[LICENSE](LICENSE) for the full terms, and [NOTICE](NOTICE) for the copyright
notices and the statement of what this program is a modified version of.

Found a bug? [Open an issue](https://github.com/echo4eva/larprary/issues/new).
