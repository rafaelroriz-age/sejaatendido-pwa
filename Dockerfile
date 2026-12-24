# ─── Build Stage ───
FROM node:20-alpine AS build
WORKDIR /app

ARG VITE_API_URL=https://sejaatendido-backend.onrender.com
ARG VITE_VAPID_PUBLIC_KEY
ARG VITE_ASAAS_TOKENIZATION_KEY
ARG VITE_ASAAS_ENV=production
ARG VITE_AMBIENTE=
ENV VITE_API_URL=$VITE_API_URL
ENV VITE_VAPID_PUBLIC_KEY=$VITE_VAPID_PUBLIC_KEY
ENV VITE_ASAAS_TOKENIZATION_KEY=$VITE_ASAAS_TOKENIZATION_KEY
ENV VITE_ASAAS_ENV=$VITE_ASAAS_ENV
ENV VITE_AMBIENTE=$VITE_AMBIENTE

COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# ─── Production Stage ───
FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
