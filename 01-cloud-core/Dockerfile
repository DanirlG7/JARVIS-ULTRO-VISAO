# Contexto de build na RAIZ do repositorio (docker build -f 01-cloud-core/Dockerfile .)
# Imagens com versao fixa (trava 16).
FROM eclipse-temurin:21.0.13_9-jdk-noble AS build
WORKDIR /src

COPY 01-cloud-core/mvnw 01-cloud-core/pom.xml ./
COPY 01-cloud-core/.mvn ./.mvn
RUN chmod +x ./mvnw && ./mvnw -q -B dependency:go-offline

COPY 01-cloud-core/src ./src
RUN ./mvnw -q -B -DskipTests package

FROM eclipse-temurin:21.0.13_9-jre-noble
WORKDIR /app

COPY --from=build /src/target/*.jar /app/app.jar
# Embute prompts e base de conhecimento para deploy sem volumes (ex.: Render Free)
COPY prompts /app/prompts
COPY 04-knowledge-base /app/knowledge-base

ENV JAVA_OPTS="-XX:MaxRAMPercentage=75.0 -XX:+UseSerialGC -XX:TieredStopAtLevel=1 -Xss512k"
EXPOSE 8080

ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar /app/app.jar"]
