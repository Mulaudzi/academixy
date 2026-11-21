# Local verification fallback only: preserve a verified browser stack when cold apt is unavailable.
ARG CACHED_RUNNER
ARG TESTED_WEB
FROM ${TESTED_WEB} AS tested-web
FROM ${CACHED_RUNNER}
COPY --from=tested-web /usr/local/lib/php/extensions/no-debug-non-zts-20230831/gd.so /usr/local/lib/php/extensions/no-debug-non-zts-20230831/gd.so
RUN php -r '$g=gd_info();exit($g["JPEG Support"]&&$g["PNG Support"]&&$g["WebP Support"]?0:1);'
WORKDIR /workspace
COPY package.json package-lock.json ./
# Inherited frontend and PHP dependencies must not survive replacement by the tested web image.
RUN rm -rf /workspace/dist /workspace/api
COPY --from=tested-web /var/www/html/ ./dist/
COPY api ./api
COPY --from=tested-web /opt/academixy/api/vendor/ ./api/vendor/
COPY src ./src
COPY public ./public
COPY tests ./tests
COPY scripts/local ./scripts/local
COPY scripts/checkpoint ./scripts/checkpoint
COPY scripts/checkpoint2 ./scripts/checkpoint2
COPY scripts/checkpoint3 ./scripts/checkpoint3
COPY scripts/checkpoint3c ./scripts/checkpoint3c
COPY scripts/autonomous ./scripts/autonomous
COPY docker/checkpoint ./docker/checkpoint
COPY index.html vite.config.ts tsconfig*.json tailwind.config.ts postcss.config.js eslint.config.js playwright.config.ts ./
