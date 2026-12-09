FROM node:24-bookworm-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
    git \
    curl \
    jq \
    ripgrep \
    python3 \
    ca-certificates \
  && rm -rf /var/lib/apt/lists/*

# Non-root user with minimal privileges
RUN groupadd --gid 1001 agent || true \
  && useradd --uid 1001 --gid 1001 --create-home --shell /bin/bash agent \
  && mkdir -p /workspace /home/agent/.claude /home/agent/.codex /home/agent/.npm-global \
  && chown -R agent:agent /workspace /home/agent

USER agent
ENV HOME=/home/agent
ENV NPM_CONFIG_PREFIX=/home/agent/.npm-global
ENV PATH="/home/agent/.npm-global/bin:${PATH}"
ENV CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1
ENV DISABLE_TELEMETRY=1

WORKDIR /workspace
ENTRYPOINT ["/bin/bash"]
