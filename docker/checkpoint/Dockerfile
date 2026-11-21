FROM node:22-bookworm-slim@sha256:18052396bf1d0c6e0a8c58181b5c1457da19409efbd5032a3f4d86974e74d13c AS frontend
WORKDIR /build
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY index.html vite.config.ts tsconfig*.json tailwind.config.ts postcss.config.js ./
COPY src ./src
COPY public ./public
ENV VITE_API_BASE_URL=/api
RUN npm run build

FROM composer:2.2.32@sha256:12fc3d97d70cb8c839de5dfac8bb54123d70d802aaa8f765307a3d6756fc75b9 AS php-dependencies
WORKDIR /dependencies
COPY api/composer.json api/composer.lock ./
RUN composer validate --strict --no-check-publish \
    && composer install --no-dev --prefer-dist --no-interaction --no-progress --no-scripts --classmap-authoritative

FROM php:8.3-apache-bookworm@sha256:a14446c32a3c8aeb9b4dac7fb73b03dfd8006e670d9b43ea7947e4030d3cbae6 AS php-runtime
RUN printf '%s\n' 'Acquire::Retries "2";' 'Acquire::http::Timeout "30";' 'Acquire::https::Timeout "30";' > /etc/apt/apt.conf.d/99-checkpoint-network \
    && sed -i 's|http://deb.debian.org|https://deb.debian.org|g' /etc/apt/sources.list.d/debian.sources \
    && timeout 180s apt-get update && timeout 900s apt-get install -y --no-install-recommends libonig-dev libpng-dev libjpeg62-turbo-dev libwebp-dev libzip-dev \
    && docker-php-ext-configure gd --with-jpeg --with-webp \
    && docker-php-ext-install pdo_mysql mbstring gd zip \
    && a2enmod rewrite headers expires deflate \
    && rm -rf /var/lib/apt/lists/*

FROM php-runtime AS web
COPY --from=frontend /build/dist/ /var/www/html/
COPY api/ /opt/academixy/api/
COPY --from=php-dependencies /dependencies/vendor/ /opt/academixy/api/vendor/
COPY docker/checkpoint/entrypoint.sh /usr/local/bin/checkpoint-entrypoint
COPY docker/checkpoint/bootstrap.php /opt/checkpoint/bootstrap.php
COPY scripts/checkpoint2/storage-http.php /opt/checkpoint/storage-http.php
COPY scripts/checkpoint2/migration-tests.php /opt/checkpoint/migration-tests.php
COPY scripts/checkpoint2/recover-main.php /opt/checkpoint/recover-main.php
COPY docker/checkpoint/apache.conf /etc/apache2/sites-available/000-default.conf
RUN printf 'Listen 8095\n' > /etc/apache2/ports.conf \
    && chmod +x /usr/local/bin/checkpoint-entrypoint \
    && mkdir -p /runtime /private/uploads /opt/academixy/storage/private-uploads \
    && chown www-data:www-data /opt/academixy/storage/private-uploads \
    && chmod 700 /opt/academixy/storage/private-uploads \
    && ln -s /runtime /opt/academixy/storage/local
COPY docker/checkpoint/uploads.ini /usr/local/etc/php/conf.d/checkpoint-uploads.ini
ENV ACADEMIXY_ROOT=/opt/academixy APP_ENV=local
ENTRYPOINT ["checkpoint-entrypoint"]
CMD ["apache2-foreground"]

FROM php-runtime AS runner
USER root
COPY --from=frontend /usr/local/bin/node /usr/local/bin/node
COPY --from=frontend /usr/local/lib/node_modules /usr/local/lib/node_modules
RUN ln -s /usr/local/lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
    && ln -s /usr/local/lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx \
    && sed -i 's|http://deb.debian.org|https://deb.debian.org|g' /etc/apt/sources.list.d/debian.sources \
    && timeout 180s apt-get -o Acquire::Retries=2 -o Acquire::https::Timeout=25 update \
    && DEBIAN_FRONTEND=noninteractive timeout 900s apt-get -o Acquire::Retries=2 -o Acquire::https::Timeout=25 install -y --no-install-recommends fonts-liberation fonts-dejavu-core python3 \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /workspace
COPY package.json package-lock.json ./
COPY --from=frontend /build/node_modules ./node_modules
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
# All browser revisions come from the locked Playwright package, not rolling distro Chromium.
RUN DEBIAN_FRONTEND=noninteractive timeout 900s node node_modules/playwright/cli.js install --with-deps chromium firefox webkit \
    && node --input-type=module -e 'import {chromium} from "playwright"; import {symlinkSync,accessSync} from "node:fs"; accessSync(chromium.executablePath()); symlinkSync(chromium.executablePath(),"/usr/bin/chromium");'
COPY --from=web /opt/academixy/api ./api
COPY --from=frontend /build/dist ./dist
COPY src ./src
COPY public ./public
COPY index.html vite.config.ts tsconfig*.json tailwind.config.ts postcss.config.js eslint.config.js ./
COPY scripts/local ./scripts/local
COPY scripts/checkpoint ./scripts/checkpoint
COPY scripts/checkpoint2 ./scripts/checkpoint2
COPY scripts/checkpoint3 ./scripts/checkpoint3
COPY scripts/checkpoint3c ./scripts/checkpoint3c
COPY scripts/autonomous ./scripts/autonomous
COPY scripts/checkpoint4 ./scripts/checkpoint4
COPY scripts/checkpoint5 ./scripts/checkpoint5
COPY scripts/checkpoint6 ./scripts/checkpoint6
COPY scripts/checkpoint7 ./scripts/checkpoint7
COPY scripts/checkpoint8 ./scripts/checkpoint8
COPY scripts/upload-replay ./scripts/upload-replay
COPY tests ./tests
COPY playwright.config.ts ./playwright.config.ts
COPY docker/checkpoint ./docker/checkpoint
RUN mkdir -p /runtime /workspace/storage && ln -s /runtime /workspace/storage/local \
    && chmod +x /workspace/docker/checkpoint/entrypoint.sh
COPY --from=web /usr/local/etc/php/conf.d/checkpoint-uploads.ini /usr/local/etc/php/conf.d/checkpoint-uploads.ini
ENV ACADEMIXY_ROOT=/workspace APP_ENV=local
ENTRYPOINT ["/workspace/docker/checkpoint/entrypoint.sh"]
CMD ["node", "scripts/checkpoint/container-runner.mjs"]
