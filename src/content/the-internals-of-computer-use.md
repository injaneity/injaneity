---
created: 2026-05-05
category: Computer use
description: How Claude Cowork and OpenAI's Codex control apps on your Mac, through CGEvents and the accessibility tree, and how pi-computer-use takes it further.
image: /images/computer-use-internals-hero.jpg
modified: 2026-05-05
---

# The Internals of Computer Use

![](/images/computer-use-internals-hero.jpg)

**pi-computer-use** hit 500 stars on GitHub! To celebrate, I'll be sharing how Cowork and Codex implement it, what technologies they use, and how we take it a step further.

**Computer use** has been a revelation lately, and for good reason - seeing the agent that once was a chatbot, now be able to physically control apps on your device, is a simultaneously exciting and disorienting change.

But how *exactly* does computer use work, and can you trust it?

## A brief timeline of computer use

- **22nd October 2024** - Anthropic announces the public-beta computer use API for Claude Sonnet 3.5
- **28th May 2025** - Sky is unveiled (limited access) as a Mac AI assistant that can act in all screens and understand the content of all apps
- **23rd October 2025** - Sky (and its team) is [acquired by OpenAI](https://openai.com/index/openai-acquires-software-applications-incorporated/)
- **23rd March 2026** - Computer Use is introduced to Claude Cowork
- **16th April 2026** - OpenAI's own version of computer use is added to the Codex desktop app

## The technology behind computer use

It's clear that computer use is not *exactly* a new development, but it has definitely entered the public consciousness recently with Codex's implementation. So what sets these implementations apart?

While all agent-based computer use solutions largely rely on specific commands being called (scroll, click, drag, etc.), how these commands are implemented under the hood are very different.

### CGEvents

![The CGEvent loop](/images/computer-use-cgevent-loop.jpg "The CGEvent loop: pixels first")

[CGEvents](https://developer.apple.com/documentation/coregraphics/quartz-event-services) are macOS's low-level event primitives, part of CoreGraphics / Quartz Event Services. They let a program synthesise mouse, keyboard, and scroll events and post them into the system event stream. This is what Claude Cowork uses by default to simulate user behaviour (on top of using Connectors, which are app-specific and not generalisable).

This works out of the box with no issues, but comes with one caveat: CGEvent-based automation operates through the same global input surface the user normally uses: the visible cursor, the active window, keyboard focus, and the current screen layout.

In practice, this means CGEvent automation often competes with the user for control of the desktop. This means that it cannot truly run in the background, and will interrupt regular user activity. So what next?

### AXUI (Accessibility Tree)

![The AXUI loop](/images/computer-use-axui-loop.jpg "The AXUI loop: meaning first")

[AXUIElement](https://developer.apple.com/documentation/applicationservices/axuielement) is the macOS Accessibility API, originally built for assistive technologies (such as screen readers). Rather than treating the screen as a grid of pixels, the API exposes a tree of UI elements. This includes their position in the hierarchy, their display position, information about what they are, and the actions they can perform.

Before OpenAI shipped Codex, it acquired Software Applications Incorporated, the company behind Sky, a natural-language interface for the Mac that came from the Mac automation lineage: Workflow, Shortcuts, AppleScript, app intents, and native desktop integration.

[Codex computer-use](https://developers.openai.com/codex/app/computer-use) implementation is based on Sky, and that it uses the macOS accessibility hierarchy / AX Tree to ingest the structure of open application windows as context for the model.

## Building pi-computer-use

I built pi-computer-use as a transparent way to understand how apps on my laptop were being controlled, and see whether a fully background-only *and* parallel agentic implementation could be achieved with open source.

![The pi-computer-use loop](/images/computer-use-pi-loop.jpg "The pi-computer-use loop: AX first, CGEvent second")

I preferred AXUIElement for one key reason: the agent can reason over the element roles, labels, and values within a defined hierarchy, rather than guessing from vision what the available actions are.

The basic rule is simple: use AXUIElement whenever possible, and only fall back to raw pointer or keyboard events when the accessibility layer cannot complete the task. In pi-computer-use, the agent is encouraged to target semantic accessibility refs instead of screen coordinates.

### Strict Mode

One key feature of pi-computer-use that I particularly love is strict mode: being able to enforce that the agent works fully in the background. This requires some strong upgrades to our AX-based navigation.

AXUIElement is powerful, but it is not a perfect agent interface: the raw accessibility tree can be verbose and inconsistent. To enable models to perform better on exposed accessibility elements, we need semantic AX.

### Semantic AX

pi-computer-use converts the tree into a compact, model-readable state. Important elements are assigned refs like `{e1}`, `{e2}`, and `{e3}`. Each ref carries the information the model needs to make a decision: role, label, value, frame, state, and capabilities such as whether the element can be pressed, focused, scrolled, adjusted, or have its value set.

The semantic layer also lets the system report what actually happened. After each action, pi-computer-use can return not just a screenshot, but a new semantic state and execution metadata. That metadata can tell the agent whether the action stayed on the background-safe AX path or had to fall back to default foreground behavior.

### MCP-less design

MCP is useful when you want to expose external systems as tools, especially across clients. But I wanted the control surface to feel native, and make the available actions obvious to the agent without flooding the context window with a huge verbose tool schema.

[@badlogicgames](https://x.com/badlogicgames) has a [good article](https://mariozechner.at/posts/2025-11-02-what-if-you-dont-need-mcp/) on that.

pi-computer-use exposes a small, direct tool surface, such as click, scroll and wait. The goal is not to expose every possible macOS automation primitive, but instead a standardised set of actions across both AXUI and CGEvent - which the runtime will interpret and execute independently.

### Check out pi-computer-use!

https://github.com/injaneity/pi-computer-use

***

You can find the X mirror [here](https://x.com/injaneity/status/2051730711712063994).
