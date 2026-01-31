# custom-euler-front-end

Hopefully soon this repo will be uneccisary, the Euler Finance team has assured me that they heard my feedback and will be providing upgrades in the coming weeks. But until then, this still seems to be the best solution for those who need one right now.

---

This is a proof-of-concept repository to demonstrate the viability of using https://euler.finance smart-contracts without the use of their indexer, nor API.

This allows you to quickly manage your current open positions, but currently does not enable you to open new ones.

This UI was developed with little-to-no intervention from myself, Claude was only instructed with 2 transactions, a Monad RPC, a monadvision API key, a dump of the failed API calls, instructions to use lit.dev for minimal overhead, and to use EIP6963 for simple and reliable wallet discovery. This demonstrates the relative triviality of this issue.

At the time of writing, this seems to be signficiantly more reliable and performant than their current UI, this repo is provided to the public as a reference for the minimal expectations that a blockhain dApp UI should have - rely on centralized infrastructure minimally, always query on-chain when possible.

just `npm install && npm run dev` and off it goes.

---

This repo is not intended as a demonstration on the capabilities of currently available LLMs, those who know me personally know how much I meme on their mismanagement and AI slop, it is to demonstrate how basic considerations to data-flows and leaner overall code produces more reliable solutions that can better empower users for what DeFi has to offer. A flakey centralized API should not prevent users from protecting themselves against liquidation on a DeFi protocol.
