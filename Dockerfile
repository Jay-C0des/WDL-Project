
FROM eclipse-temurin:17-jdk

WORKDIR /app

COPY . .

# Compile the Java backend
RUN javac --add-modules jdk.httpserver -d /app Server.java

# Render's application port
EXPOSE 10000

# Start the Java server
CMD ["java", "--add-modules", "jdk.httpserver", "-cp", "/app", "Server"]
