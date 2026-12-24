# SwapTest playground

Open `frontend/index.html` directly or serve the folder from the repo root with
`python -m http.server 8080 --directory frontend --bind 127.0.0.1`.
Visit http://127.0.0.1:8080. No build, API key or package install is required.

- Select the context reader or memory bot and run an example. These browser demos mirror the single-case logic of the Python examples at revision 90bd08a. They do not run Python or call a language model.
- Edit the question, context and swap. The preview replaces every exact occurrence. Expected answers default to the swap text unless customized. The fee example uses numeric expectations.
- Click the A and B keys to highlight each version. The original 3D model was rendered in Blender Cycles as local WebP frames. Use pause to stop motion. The page respects reduced motion.
- The HTTP option posts the question and each context separately to the URL you supply. It expects a JSON response with a top-level answer field. The browser requires CORS and may block insecure requests on HTTPS pages. Requests omit credentials and redirects. The pair times out after 60 seconds. Use only endpoints you trust. Do not put secrets in the URL.
- For other targets, export YAML and adapt its target section with the repository documentation. For demo exports, save the file alongside `examples/toy_bots.py` and run `swaptest examples/case.yaml` with the CLI installed.
- History stays in memory for up to 20 runs and disappears on reload. A pass only describes the two answers tested.

Run `node --test frontend/engine.test.js` from the repository root with Node 18+ to check the browser logic. The tests mock HTTP. DM Sans is bundled under the [SIL Open Font License](assets/OFL.txt).
