# API de Dona BCS · Node.js 20 + Express
FROM node:20-alpine

WORKDIR /app

# Primero solo las dependencias (se aprovecha la caché de Docker)
COPY package*.json ./
RUN npm install --no-audit --no-fund

COPY src ./src

ENV NODE_ENV=development \
    PORT=3001
EXPOSE 3001

# nodemon reinicia la API al editar backend/src (montado como volumen en docker-compose)
CMD ["npm", "run", "dev"]
