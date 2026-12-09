FROM eclipse-temurin:17-jdk

WORKDIR /app

COPY . .

RUN javac --add-modules jdk.httpserver Server.java

EXPOSE 10000

CMD ["java", "--add-modules", "jdk.httpserver", "Server"]