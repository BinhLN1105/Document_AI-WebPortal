# check=skip=SecretsUsedInArgOrEnv
# (Supabase anon key là khóa public, vốn đã nằm trong bundle gửi tới trình duyệt)

FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Vite nhúng các biến VITE_* vào bundle lúc build, không đọc lúc chạy container
ARG VITE_API_BASE_URL
ARG VITE_SUPABASE_URL
ARG VITE_SUPABASE_ANON_KEY
RUN npm run build

FROM nginx:stable-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
