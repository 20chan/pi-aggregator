FROM node:26-slim AS web
RUN npm install -g pnpm@12.25.1
WORKDIR /src
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml biome.json ./
COPY packages/design/package.json packages/design/
COPY packages/protocol/package.json packages/protocol/
COPY packages/frontend/package.json packages/frontend/
RUN pnpm install --frozen-lockfile --filter @pi-aggregator/frontend...
COPY packages/design packages/design
COPY packages/protocol packages/protocol
COPY packages/frontend packages/frontend
RUN pnpm --filter @pi-aggregator/frontend build

FROM mcr.microsoft.com/dotnet/sdk:10.0 AS api
WORKDIR /src
COPY Directory.Packages.props global.json ./
COPY src/Aggregator.Api/Aggregator.Api.csproj src/Aggregator.Api/
RUN dotnet restore src/Aggregator.Api/Aggregator.Api.csproj
COPY src/Aggregator.Api src/Aggregator.Api
COPY --from=web /src/src/Aggregator.Api/wwwroot src/Aggregator.Api/wwwroot
RUN dotnet publish src/Aggregator.Api/Aggregator.Api.csproj -c Release --no-restore -o /app

FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=api /app .
# Created here so the named volume inherits the non-root owner.
RUN mkdir /data && chown $APP_UID /data
USER $APP_UID
ENV AGG_DB_DIR=/data ASPNETCORE_HTTP_PORTS=8080
EXPOSE 8080
VOLUME /data
ENTRYPOINT ["dotnet", "Aggregator.Api.dll"]
