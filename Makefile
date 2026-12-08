.PHONY: model dev build start up down

MODEL_DIR := /home/leekwan/code/aiap26-sovereign-sow-lee-kwan-680J/models
MODEL_FILE := $(MODEL_DIR)/granite-4.2-3b-Q4_K_M.gguf
MODEL_URL := https://huggingface.co/ibm-granite/granite-4.2-3b-GGUF/resolve/main/granite-4.2-3b-Q4_K_M.gguf

model:
	mkdir -p $(MODEL_DIR)
	curl -L -o $(MODEL_FILE) $(MODEL_URL)

dev:
	npm run dev

build:
	npm run build

start:
	npm start

up:
	docker compose up --build -d

down:
	docker compose down
