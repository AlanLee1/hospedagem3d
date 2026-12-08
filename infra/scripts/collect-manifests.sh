#!/bin/sh
# Copia só os package.json do monorepo (raiz + workspaces) para $1, preservando caminhos.
# Usado no estágio "manifests" dos Dockerfiles: a camada de `npm ci` só invalida quando
# um package.json, o lockfile ou o .npmrc mudam, não a cada mudança de código.
set -eu
out="${1:?destino}"
mkdir -p "$out"
cp package.json package-lock.json .npmrc "$out/"
for dir in apps packages tests; do
  [ -d "$dir" ] || continue
  find "$dir" -mindepth 2 -maxdepth 2 -name package.json | while read -r f; do
    mkdir -p "$out/$(dirname "$f")"
    cp "$f" "$out/$f"
  done
done
