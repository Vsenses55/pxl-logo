# PXL logo

The animated PXL logo as a single web page. No build step and no libraries: open `index.html` or host the folder as is.

- `index.html`: the page, the logo shapes and the animation
- `favicon.svg`: the tab icon

The settings are at the top of the script in `index.html`:

- `guides`: draw the guide lines during the intro
- `leadIn`: seconds of guide lines before the first color appears
- `hover`: replay the letters on hover or tap
- `speed`: 1 is normal speed

The background color is `#faf5eb`, set in the `<style>` block and in the `theme-color` tag.
