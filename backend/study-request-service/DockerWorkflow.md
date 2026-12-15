# Remove the old container
docker rm -f study-container

# Rebuild the image
docker build -t study-img:latest .

# Create a new container
docker run -d --name study-container -p 3005:3005 study-img:latest

# Check logs
docker logs -f container name

# Check compose config
docker compose config

# Force-recreate peer-serv to reload .env
docker compose up -d --force-recreate peer-serv

# run containers with my env values
docker compose --env-file ./backend/study-request-service/.env up

# run prisma studio Ui
docker compose exec peer-serv ./node_modules/.bin/prisma studio --browser none

# rebuild image 
docker compose --env-file ./backend/study-request-service/.env up -d --build peer-serv

# run test
docker compose exec peer-serv npm test