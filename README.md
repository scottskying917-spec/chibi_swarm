# Chibi Swarm

**English** · [繁體中文](README.zh-TW.md)

A cute little office on your desktop where four AIs live: Claude, GPT, Gemini and Grok. See at a glance who is doing what, how much usage each has left and who needs you. Talk to them in the chat beside the room, and they share the work.

Made for people who don't write code: everything is said in plain words, never in commands. The app speaks English, Traditional Chinese and Japanese.

## Watch the film

https://github.com/user-attachments/assets/daf0ec29-ba10-45e8-9772-573e3cda328b

One minute, with music. There is a Chinese one on the [Chinese page](README.zh-TW.md).

| See who's doing what | Make your own character |
|---|---|
| ![The office with the four at work](media/room.png) | ![The character maker](media/maker.png) |

> A free, open-source hobby project. It is not made, endorsed or sponsored by Anthropic, OpenAI, Google or xAI, and the names belong to them. The app only starts the official programs that you installed and signed in to yourself.

## Download

Windows only. Get it from [Releases](../../releases/latest), either way:

- **Installer**, `Chibi-Swarm-Setup-<version>.exe`: open it, and it installs and starts by itself. No administrator rights needed. Remove it in Windows Settings → Apps.
- **Zip**, `Chibi-Swarm-<version>-win-x64.zip`: unpack it anywhere and open `Chibi Swarm.exe`.

The app is not signed, so Windows may warn you: choose **More info** → **Run anyway**. Removing the app keeps your conversations, boards and projects.

The first time, the app takes you to **Connect AI**. Press **Install** or **Sign in** for each AI you want. One is enough to start, and the board is arranged for the ones you connected. GPT and Gemini work with a free account; Claude needs a paid plan. With two or more they can also hold meetings, check each other's work and take over when an allowance runs out.

**Updates**: when there is a new version, a small card appears at the bottom left of the office and says what changed. Nothing is installed until you press the button.

## What you need

| To use | You need |
|---|---|
| The try-out, the six rooms, the board, the sounds | Nothing else |
| The chat | At least one of the official programs, installed and signed in (two or more for meetings): Claude Code, Codex, Antigravity (`agy`), Grok. A free account is enough for Codex and Antigravity, with less usage and fewer models; Claude Code needs a paid plan; a free Grok account may only get a small trial. **Connect AI** in the app walks you through it |
| Usage left | The program of each AI you want to see |
| Seeing what you do in your own terminal | Press **Link** for that AI in **Connect AI**. It shows you the lines it would add first, and you can take them out at any time |

## What it does

**The office**
- One room for each project, in six styles: gaming, deep sea, Japanese, palace, loft and office. Move the furniture around and save it as a template.
- A piece is missing? Describe it in one line under **Arrange**, and an AI draws it. You see it before it goes into the room.
- Four characters with their own personalities. How they sit, wait, rest or doze off tells you how things are going, and you can pick them up. When nothing is to be done they chat, drink tea, play games and now and then have a little fight.
- When an AI calls in helpers, that many little ones walk in through the door, hurry their boss along, have a good laugh when the work is done, and go home.

**Working together**
- Tell the lead what you want. It hands out the work by the **board**, where you choose who does what, how hard they think and who steps in.
- When the lead runs out of usage halfway, the next one takes over by itself.
- Thought of something while they are busy? Just press Enter. They see it at their next step.
- Want it done later, or every morning at nine? Just say so, and confirm the card.
- When they are done, a faint line in the input suggests what you may want to say next. Tab puts it in.
- When another project is done, its tab twinkles until you look at it.
- **Meetings**: call any two or more. Nobody is in charge: everyone speaks, and they take turns summing up. They think on their own first, then answer each other and settle on one answer. You can join in.
- See which files were changed, and put them back with a few clicks.
- Turn the chat over into a real terminal and back. It stays the same conversation.
- Would you rather have the chat on the left? Hold the empty space at its top and drag it across.
- You choose what they may do without asking, for each conversation.

**Your own characters**
- **Make one yourself**, like in a game: hair, face, ears, clothes, shoes, colors, poses. It costs no usage.
- **Let AI style one** from a sentence or a picture.
- **Use a picture** (experimental): an AI redraws it in the style of the four. It comes out differently every time, so you may have to draw it again.
- Send your character to a friend as one file.

**And also**: a list of shortcuts when you type "/", skills you can teach them (the lead can read one first and say whether it looks dangerous), notifications only when you are needed or everything is done, background music, voice typing, and a mode that saves memory.

## Privacy

- The app itself uploads nothing. To look for new versions it reads one small file each from this project's download page and from the makers of the programs you installed, without anything about you.
- What you write in the chat, and what is in your project, goes to the AI you use, through its own official program. How it is used there depends on that company's terms and your settings. A picture you ask an AI to redraw is sent to that AI as well.
- It never touches passwords, tokens or credential files. It changes an AI's settings file only when you press **Link** in **Connect AI**, and takes that out again when you ask it to. When GPT leads, Codex itself may note your project as trusted in its own settings.
- Your conversations, boards and settings stay on this computer, in `%APPDATA%\chibi_swarm`. The copies for putting files back are in `%LOCALAPPDATA%\chibi_swarm\undo` for up to 14 days.
- **Auto** mode asks you nothing. Claude and GPT have safety checks of their own then; Gemini and Grok do not, so try it in a folder that doesn't matter first.
- With **Gemini on the web** you can have Claude press the buttons for you in your Chrome. It can see that page, including the titles of your chats beside it. The app lets it onto that one site only, with only your two pictures and the prompt. Google's terms do not allow operating pages automatically where it has not opened them for that; they do not say clearly whether this counts, and if it does, your account could be suspended. If in doubt, press the buttons yourself.

The [Chinese page](README.zh-TW.md) tells more about each of these.

## Change it yourself

You need Windows and Node.js 26. Everything is in `chibi_swarm/`:

```
cd chibi_swarm
npm ci
npm run build         build
npm start             open it
npm run installer     make the installer, in release/<version>/
```

| Where | What |
|---|---|
| `chibi_swarm/src/domain` | The rules: characters, rooms, the board, usage, how the chat is shown |
| `chibi_swarm/src/main` | The main process: files, notifications, finding the programs |
| `chibi_swarm/src/chat-host` | Talks to the four programs |
| `chibi_swarm/src/term-host` | The terminal behind the chat |
| `chibi_swarm/src/renderer` | What you see |
| `chibi_swarm/src/maker` | The character maker: parts and drawing |
| `chibi_swarm/assets` | The pictures (**not licensed**) |

## License

- **Code**: MIT ([LICENSE](LICENSE)). Change it and use it as you like.
- **Pictures** (characters, outfits, furniture, rooms, icons, the film): **not licensed**. Please don't use them elsewhere. See [LICENSE-ART.md](LICENSE-ART.md).
- **The four main characters** were originally designed by [ZipZipPipe](https://www.pixiv.net/artworks/148186519). These are non-commercial chibi fan versions.
- **Characters you make yourself** in the app are yours to use and share.
- The four names and trademarks belong to their companies and are not part of the license. If you use the code, please don't make it look like an official product of theirs.

Fonts: jf open-huninn and GenSen Rounded, SIL OFL 1.1 (full texts in `chibi_swarm/src/renderer/fonts/`). The licenses of the packages are in the app under Help → About.
