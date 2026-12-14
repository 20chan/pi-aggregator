# Build context: repo root (needs Directory.Packages.props).
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY Directory.Packages.props global.json ./
COPY src/Aggregator.Api/Aggregator.Api.csproj src/Aggregator.Api/
RUN dotnet restore src/Aggregator.Api/Aggregator.Api.csproj
COPY src/Aggregator.Api src/Aggregator.Api
RUN dotnet publish src/Aggregator.Api/Aggregator.Api.csproj -c Release --no-restore -o /app

FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=build /app .
# Created here so the named volume inherits the non-root owner.
RUN mkdir /data && chown $APP_UID /data
USER $APP_UID
ENV AGG_DB_DIR=/data ASPNETCORE_HTTP_PORTS=8080
EXPOSE 8080
VOLUME /data
ENTRYPOINT ["dotnet", "Aggregator.Api.dll"]
