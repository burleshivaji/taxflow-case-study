#!/usr/bin/env bash
# Run this yourself. It prints a URL, you open it, you click Authorize.
# The token it saves stays on your machine.
[ -d "$HOME/.local/node-v20.18.1/bin" ] && export PATH="$HOME/.local/node-v20.18.1/bin:$PATH"
npx --yes netlify-cli@17 login
