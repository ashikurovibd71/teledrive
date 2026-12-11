# Telegram Bot & Private Channel Setup

TeleVault uses an official Telegram Bot to store backed-up photos inside a private Telegram channel that only you (and your bot) can access.

## 1. Create a Telegram Bot

1. Open Telegram and message `@BotFather`.
2. Send `/newbot` and follow the prompts to choose a display name and username (ending in `bot`, e.g., `my_televault_bot`).
3. Copy the **Bot Token** returned by BotFather (format: `123456789:ABCdef...`).

## 2. Create a Private Channel

1. In Telegram, create a **New Channel**.
2. Set the channel type to **Private**.
3. Open **Channel Info → Administrators → Add Administrator**.
4. Search for your bot's username and add it as an administrator.
5. Grant the bot **Post Messages** permission (required for `sendPhoto` and `sendDocument`).

## 3. Find Your Private Channel ID

1. Post any message in your private channel.
2. Forward that message to `@userinfobot` or `@RawDataBot`, **or** call:
   ```bash
   curl "https://api.telegram.org/bot<YOUR_BOT_TOKEN>/getUpdates"
   ```
3. Look for `"chat": { "id": -1001234567890, "type": "channel" }`. Private channel IDs always begin with `-100`.

## 4. Connect in TeleVault

1. Sign in to TeleVault and open **Settings**.
2. Paste your **Bot Token** and **Private Channel ID** (`-100...`).
3. Choose the default upload mode:
   - **`sendDocument` (Recommended)**: Preserves original image resolution, filename, and EXIF metadata (up to 50 MB via standard Bot API).
   - **`sendPhoto`**: Applies Telegram photo compression for faster previews (automatically falls back to `sendDocument` if a file exceeds Telegram's 10 MB photo limit).
4. Click **Save Telegram Config**, then click **Test Connection**. TeleVault runs `getMe`, `getChat`, and `getChatMember` to verify your bot has `administrator` rights and `can_post_messages` enabled.
