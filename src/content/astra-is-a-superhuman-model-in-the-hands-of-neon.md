---
created: 2026-11-29
category: AI
description: If your outcomes are clearly measurable, Astra is far better used in conjunction with Neon than as a standalone model.
image: /images/astra-neon-hero.jpg
modified: 2026-11-29
---

# Astra is a superhuman model in the hands of Neon

![](/images/astra-neon-hero.jpg)

tl;dr: If your outcomes are clearly measurable, Astra is far better used in conjunction with Neon than as a standalone model.

GPT 6.2 Astra has been a enigmatic model - it was badly received on release, but seems to perform incredibly in niche use cases and specialised work. So how can you make the most of that esoteric capability?

I competed in a 48 hour buildathon recently where I only had 7 hours to cook (i blame [@rnaees](https://x.com/@rnaees)), and within that timeframe, I caught up to #20 out of 500+ teams with no ultrafast or fast mode enabled.

![Buildathon Supervisor Check-In live standings](/images/astra-buildathon-check-in.png "Buildathon Supervisor Check-In live standings")

So what can you do to get the most out of Astra?

### Accounting for Astra's weaknesses

We start with shoring up Astra's main weaknesses: coherence and readability. It is highly capable, but at some point it speaks a language that I myself don't understand. The solution is to not talk to Astra at all!

I chose the model with the strongest readability and coherence at the time of writing, which is Gemini 4 Neon. I could go on about how incredible the model is to work with, but the essence is this: talk to the model you enjoy working with the most, and let it control the most capable model you have.

I threw this prompt into [@t3dotcodes](https://x.com/@t3dotcodes) and let it cook (replace the placeholders in <> accordingly):

> Let's hillclimb on this \<url>.  Spin up 6.2 Astra threads and act as their orchestrator, using an automated check-in through which you can communicate with me in intervals. Before you begin, ensure that the eval we are hillclimbing against is sound, and make sure to steer Astra when needed

The result? I can understand what my army of Astras are doing, while Neon can steer it when it goes clearly off track. If I feel that we're not moving in the right direction, I just tell Neon who conveys this to the Astras involved.

### Leveraging Astra's strengths

Astra is a woefully underrated model in my opinion, and I think most of it comes down to it being used as a main thread - where the readability is as important as the capabiltiy. It's the ideal outcome for any model to be incredible in both respects, but since we can only work with what we have, let's talk about making Astra better at what you want it to do.

I use Neon to decide what the actual objectives are: what I want to achieve, what metrics I need it to meet, and how we can effectively evaluate it. This is where you can make the most of Neon's coherence and talk through what exactly you want it to do, define everything that you can define.

Only then do you pass it to Astra, whose job is solely to "make big number go up". You'll see that you won't need to steer Astra as much anymore, and it can make incredible strides very quickly.

Ironically, Astra seems to be very good at out-of-the-box thinking only if you tell it to explicity think out of the box. This helped me push up my scores at the buildathon far quicker than without it, and it takes one sentence:

> Add a moonshot thread to be unreasonably ambitious and try more unorthodox hypotheses, and use its learnings to improve the main Astra thread

![Moonshot Blast Radius threads marked completed](/images/astra-moonshot-threads.jpg "Moonshot Blast Radius threads marked completed")

### Do I need to have two $200 subscriptions?

6.2 Astra is an incredible model, and so is Gemini 4 Neon. If you want incredible capability without the headache of reading RL-ed gibberish, this is how I set them up to succeed.

Happy hillclimbing!

***

You can find the X mirror [here](https://x.com/injaneity/status/2126915383877865667).
