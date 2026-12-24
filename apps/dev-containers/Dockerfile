# The one image of the development containers (README.md): the toolchain and scripts of every container role, and the CLI
# that the bootstrap file of a project copies out and runs. It holds no source, no dependencies and no token.
#
# Node is the image's; pnpm is not in it: the version a project declares is installed with its dependencies.
FROM node:22.24.0-bookworm-slim@sha256:c88745c2d38bc82ba20d2bdfdb18423b1d2b8968dbcfc6dbae140044ed14b31e

ARG VERSION=dev
LABEL org.opencontainers.image.version="${VERSION}" \
      dev.telperion.tool="dev-containers"

RUN apt-get update \
	&& apt-get install --yes --no-install-recommends ca-certificates git iproute2 iptables procps \
	&& rm -rf /var/lib/apt/lists/* \
	# New volumes take the owner of the folder they are first mounted on
	&& mkdir -p /workspace /store \
	&& chown node:node /workspace /store

COPY image/bin/ /usr/local/bin/
COPY cli/ /opt/dev-containers/cli/
COPY schema/ /opt/dev-containers/cli/schema/

# Whatever decides how dependencies are installed, as one value: with it the CLI knows whether an update of the image
# calls for a new install (cli/dependencies.mjs)
RUN chmod 755 /usr/local/bin/* \
	&& { node --version; cat /usr/local/bin/install-dependencies /usr/local/bin/build-dependencies; } | sha256sum | cut -c1-12 \
		| xargs printf '{ "installer": "%s" }\n' > /opt/dev-containers/cli/image.json

# pnpm, from the project's dependency volume
ENV PATH=/opt/pnpm/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

USER node
WORKDIR /workspace
