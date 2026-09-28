
buildlinux:
	rm -rf dist release
	mkdir -p dist
	npm install
	npm run build
	npm run dist -- --linux --x64

buildnative:
	rm -rf dist release
	mkdir -p dist
	npm install
	npm run build
	npm run dist
	