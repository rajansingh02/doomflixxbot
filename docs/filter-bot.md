# Filter bot

The bot can save image filters in a database channel and reply to matching
messages in groups.

## Setup

1. Add the bot to a Telegram channel for filter storage and make it an
   administrator with permission to post messages. Only administrators of
   this channel can configure the database channel and add filters.
2. In a private chat with the bot, set the channel:

   ```
   /setdbchannel -1001234567890
   ```

3. In the bot's private chat, start a filter and send its image with a caption:

   ```
   /setfilter
   ```

   ```
   [filter-The Remarried Empress;https://t.me/channelname]
   ```

   The bracketed filter tag can appear alongside other caption text.
   Links may be written as `https://t.me/channelname`, `t.me/channelname`,
   `@username`, or as a Telegram hyperlink applied to the caption's link text.

   The bot copies the image and caption to the database channel. If a filter
   with the same keyword already exists, it is replaced.
4. Add the bot to a group, then run `/enablex` there. A group administrator must
   run this command. Use `/disablex` to turn filters off in that group.

When enabled, the bot checks message text and media captions for the text after
`filter-`, case-insensitively. Filter names may contain spaces and match
anywhere in the message. If several keywords match, only the longest match
replies. The reply contains the saved image, the caption `If you are not part
of private channel kindly ask admin for link`, and an **Open link** button.

The bot must be able to receive group messages. Telegram's privacy mode may
need to be disabled in BotFather unless the bot is an administrator in the
group. To remove matching messages after 10 seconds, make the bot an
administrator with permission to delete messages.

After replying to a match, the bot schedules deletion of both the triggering
message and its reply 10 seconds later.

## Database migration

Deploy the updated modules and schema, then apply the new tables:

```
npx tgcloud push
npx tgcloud migrate
```

Schema migration is separate from `npx tgcloud push`.
