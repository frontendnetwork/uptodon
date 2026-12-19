<div align="center">
<img src="https://user-images.githubusercontent.com/4144601/220859980-3977252f-a091-485e-ab16-bea32bc66b58.svg" alt="Uptodon" width="128">

# Uptodon

A Node.js bot that posts to Mastodon when a monitored service is down.

<br/>

<picture>
	  <source srcset="https://user-images.githubusercontent.com/4144601/220864964-7afcef23-950a-4f06-a15e-2fe4d3c30989.png" media="(prefers-color-scheme: dark)">
	  <img src="https://user-images.githubusercontent.com/4144601/221250665-bb1c7829-f437-4a50-8210-ec5cdeb8f5de.png" alt="Screenshot of Mastdon Post">
	</picture>
</div>

## 👋 Introduction 
Uptodon is a simple and lightweight bot written in Node.js that automatically toots to any account on any Mastodon instance, when UptimeRobot, Better Stack, Uptime Kuma, or a generic webhook reports a downtime.

You can automate your workflow and inform the followers of your account that your service is down and also when it's up again, so you can focus on fixing what causes the downtime of your service. 

## 🧑🏽‍💻 Setup 
### Prerequisites
To use the bot, you'll need:
* An account on any Mastodon instance

* An application with read (`profile` or `read:accounts`, plus `read:statuses`) and write (`write:statuses`, plus `write:media` for images) rights on that instance and the access token
  <details><summary>Full explanation</summary>
  Go to your Mastodon Instance. Then go to Preferences → Development → New application → Enter your application name and apply the following settings:<br /><br />
  <picture>
	  <source srcset="https://user-images.githubusercontent.com/4144601/221251026-e6888ef5-7a80-4dc7-aa1d-b7eef666be95.png" media="(prefers-color-scheme: dark)">
	  <img src="https://user-images.githubusercontent.com/4144601/221242229-0738ad6d-da4b-4500-8171-faa260a02edb.png" alt="Rights of the application">
	</picture>
  </details>
* One configured monitor or webhook source; provider-specific requirements are listed below
* [Node.js](https://nodejs.org/) 24.x or 26+ and npm installed (required for the development and test tools)

### Get started 
Copy [`.env.example`](https://github.com/frontendnetwork/uptodon/blob/main/.env.example) to `.env`:
````bash
cp .env.example .env
````
and insert your credentials in the now created [`.env`](https://github.com/frontendnetwork/uptodon/blob/main/.env.example):
````.env
# Mastodon app
INSTANCE="https://mastodon.social" # Your mastodon instance
APP_NAME="Your app name" # The name you gave your app earlier 
HASHTAG="Yourhashtag" # Optional cosmetic prefix, not used to select history
SECRET="secret" # The access token of your mastodon app

# UptimeRobot and trigger authentication
PROVIDER="uptimerobot"
TRIGGER_SECRET="" # Set a unique secret distinct from SECRET
UPTIME_ROBOT_API_KEY="uptimerobotsecret" # Your UptimeRobot Secret for the specific monitor you want to toot about

...
````

### Configuration
#### Provider
Select one provider per deployment. All providers require `INSTANCE`, `APP_NAME`, Mastodon access token `SECRET`, and a nonblank `TRIGGER_SECRET` distinct from `SECRET`.

| `PROVIDER` | Additional required settings | Trigger |
| --- | --- | --- |
| `uptimerobot` | Monitor-specific `UPTIME_ROBOT_API_KEY` | `GET /check` |
| `betterstack` | `BETTERSTACK_API_TOKEN`, `BETTERSTACK_MONITOR_ID` | `GET /check` |
| `uptimekuma` | `KUMA_MONITOR_ID` | `POST /webhook` |
| `webhook` | None | `POST /webhook` |

Only the selected provider's settings are required. Better Stack intermediate statuses do not trigger posts.

#### Message
The messages of the bot are compeltely customizable. If `HASHTAG` is defined, it will be added before your custom message. The authenticated account is resolved with `verify_credentials`. The bot scans its latest 20 posts for the newest recognizable announcement; the hashtag is cosmetic. Deleted or older announcements, edited templates, and overlapping requests can cause duplicates. The two messages must be nonempty and distinct after whitespace normalization.

````.env
UP_MSG="is up and running again. We apologize for any inconvenience." # The hastag will be added before this
DOWN_MSG="seems to be down. We are already investigating it." # The hastag will be added before this
````

#### Images 
You will notice that the bot is not only sending a status to Mastodon, but also images. 

You can change those images in [`img/up.png`](https://github.com/frontendnetwork/uptodon/blob/main/img/up.png) and [`img/down.png`](https://github.com/frontendnetwork/uptodon/blob/main/img/down.png) or change their paths in the `.env` you created [earlier](#get-started). 

If you choose to not send images, you can also define this in the `.env`:
````.env
# If you want to use custom images, set IMAGE to true and set the path to the image in PATH_UP and PATH_DOWN
IMAGE="true" # Set to false if you do not want to send images
PATH_UP="img/up.png" # Set path for the image when the service is up again
PATH_DOWN="img/down.png" # Set path for the image when the service is down
````

#### Application configuration
You can also define the port on which the bot should be running as well as if you want to use Debug-mode.

> [!NOTE]
> Debug mode is quite straight forward but also a bit dangerous to use. Setting debug mode to true simulates downtime on authenticated polling checks and may publish a post. Incoming webhook events ignore debug mode.

````.env
# App config
PORT="1035" # Change the port if you want to do so, e.g. to 3000
DEBUG="true" # Polling checks simulate downtime and may publish a post; webhooks ignore this setting
````

## 🏃🏽‍♀️ Run the app
You should be good to go now. Just run:
````bash
npm install
npm run build
npm start
````
`npm start` runs the compiled `dist/app.js`; rebuild after changing TypeScript.

## 🪝 Set up a Webhook or Cronjob
### Webhook
For UptimeRobot, set up the Webhook in your [UptimeRobot*](https://uptimerobot.com/?rid=b61ec8a31b3087) alert contacts - [Learn more](https://blog.uptimerobot.com/web-hook-alert-contacts-new-feature/).
<br />Configure it to send an HTTPS GET to `https://bot.yourdomain.com/check?token=YOUR_TRIGGER_SECRET` when a downtime is detected. If the caller supports headers, use `Authorization: Bearer YOUR_TRIGGER_SECRET` instead and omit the query token. Never send both. URL tokens can leak through proxy logs; redact query strings. `GET /healthz` is public and does not run the bot.

<picture>
	  <source srcset="https://user-images.githubusercontent.com/4144601/221251596-7f92ea32-cff3-409d-a9db-ed6ae03df5bb.png" media="(prefers-color-scheme: dark)">
	  <img src="https://user-images.githubusercontent.com/4144601/221245004-8cb14437-71d9-4f55-b70f-9fe09220ca7d.png" alt="Webhook setup in the UptimeRobot settings">
</picture>

This is best practice, but you will need a paid account on UptimeRobot for that.

### Generic JSON and Uptime Kuma

For `PROVIDER=webhook`, send JSON containing exactly a supported status, such as `{"status":"down"}` or `{"status":"up"}`:

```bash
curl --fail --show-error -X POST https://bot.yourdomain.com/webhook \
  -H "Authorization: Bearer ${TRIGGER_SECRET}" \
  -H 'Content-Type: application/json' -d '{"status":"down"}'
```

For `PROVIDER=uptimekuma`, set `KUMA_MONITOR_ID` to the ID of the single monitor, add a Webhook notification in Uptime Kuma, select the JSON content type, and attach it to that monitor. Set the webhook URL to `https://bot.yourdomain.com/webhook?token=YOUR_TRIGGER_SECRET` (or use the Bearer header without the query token if supported). Kuma sends its native JSON payload; do not use a custom payload. Its pending and maintenance states and test notifications do not post. The configured up/down messages, not sender-provided text, are published.

Both webhook providers require JSON and authenticate before processing. Use HTTPS, prefer the Bearer header, and redact query strings from proxy logs when using a URL token. Never send both credentials. `GET /healthz` is public and does not trigger a check.

### Cronjob
For polling providers (`uptimerobot` and `betterstack`) only:
> [!WARNING]  
> It is recomended to set up a webhook, as this is more accurate and you won't run into rate-limiting issues or overload your instance.
> Please read the [Disclaimer](#disclaimer)!

You can either set up a cronjob on your server or use a web service like [Easycron](https://www.easycron.com) that points to the URL of your [Deployment](#deploy).

If you're using the cronjob on your own server, provide `TRIGGER_SECRET` securely in the cron environment and execute it every 2 minutes:
````crontab
*/2 * * * * /usr/bin/curl --fail --silent --show-error -H "Authorization: Bearer ${TRIGGER_SECRET}" https://bot.yourdomain.com/check >/dev/null 2>&1
````

## Releases

Conventional commits on `main` drive semantic-release: `fix:` makes a patch release, `feat:` a minor release, and a breaking change a major release. A release creates a GitHub tag and release, publishes Docker images tagged with the version and `latest`, and attaches a Helm chart with matching chart and app versions. Docker images are published only for releases, not for every push to `main`. npm packages are not published.

If Docker or Helm publishing fails after a release is created, rerun the corresponding workflow using **Run workflow** with the existing version (without `v`). For Docker, select `publish_latest` only when retrying the current GitHub release. The release tooling is isolated in `.github/release`; audit it separately with `npm audit --prefix .github/release`. Its current dependency tree has known audit findings.

## 🛫 Deploy
To deploy the bot to a server, some additional steps might be required, depending on your hosting provider or server provider.
It's best to check your provider's documentation and see how you can run Node.js applications. 

### Deploy to Vercel
The Deploy with Vercel button prompts for shared required variables. After choosing a provider, configure its additional required variables in Vercel as listed under [Provider](#provider); optional settings are in [`.env.example`](https://github.com/frontendnetwork/uptodon/blob/main/.env.example).

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Ffrontendnetwork%2Fuptodon&env=INSTANCE,APP_NAME,SECRET,PROVIDER,TRIGGER_SECRET&envDescription=API%20Keys%20and%20variables%20needed%20to%20deploy%20the%20bot.&envLink=https%3A%2F%2Fgithub.com%2Ffrontendnetwork%2Fuptodon%2FREADME.md%23get-started&redirect-url=https%3A%2F%2Fgithub.com%2Ffrontendnetwork%2Fuptodon)

### Deploy to Netlify
Netlify is currently unsupported: this repository does not provide a Netlify functions entry point.

## 🔗 Miscellaneous
### Dependencies
This repo depends on:
* Express, dotenv, form-data, and htmlparser2; Mastodon API requests use Node.js `fetch`.

### Further reading
* [Mastodon API](https://docs.joinmastodon.org/api/)
* [UptimeRobot API*](https://uptimerobot.com/api/?rid=b61ec8a31b3087)
* [Better Stack monitor API](https://betterstack.com/docs/uptime/api/get-a-single-monitor/)
* [Uptime Kuma webhook implementation](https://github.com/louislam/uptime-kuma/blob/master/server/notification-providers/webhook.js)

### ToDo
* [x] Get rid of the necessary Hashtag and use endpoint [accounts/statuses](https://docs.joinmastodon.org/methods/accounts/#statuses) instead
* [x] Make the up/down toots customizable  
* [x] Support Better Stack, Uptime Kuma, and generic JSON webhooks

### Disclaimer
Please use this bot only on your own instances or talk to the admins of your instance if it's okay to let a bot like this run, especially if you're using [Cronjobs](#cronjob).

All links marked with * in this repo are affiliate links.
