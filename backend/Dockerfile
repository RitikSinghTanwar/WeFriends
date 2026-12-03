FROM eclipse-temurin:25-jdk AS build
WORKDIR /app
COPY .mvn/ .mvn/
COPY mvnw pom.xml ./
RUN chmod +x mvnw && ./mvnw dependency:go-offline -B
COPY src/ src/
RUN ./mvnw package -DskipTests -B

FROM eclipse-temurin:25-jre
WORKDIR /app
COPY --from=build /app/target/api-0.0.1-SNAPSHOT.jar app.jar
EXPOSE 8080
ENTRYPOINT ["java", "-Djava.awt.headless=true", "-Xms48m", "-Xmx160m", "-XX:MaxMetaspaceSize=176m", "-XX:ReservedCodeCacheSize=24m", "-XX:CompressedClassSpaceSize=24m", "-XX:MaxDirectMemorySize=24m", "-XX:+UseSerialGC", "-XX:TieredStopAtLevel=1", "-Xss256k", "-jar", "app.jar"]
