# Godze City

My portfolio, built as a city you drive through. Scroll to drive.

**Live test:** https://godzemohan.in/godze-city/

## Who

Mohan Kumar K, video editor and coder in Bengaluru. BCA student.
Contact: contact@godzemohan.in

## How it works

- Plain HTML, CSS and JavaScript. No framework and no build step.
- Scrolling drives short video clips, one for each place in the city.
- `app.js` unpacks each clip and draws it frame by frame with WebCodecs, so it moves smoothly forwards and in reverse. Older browsers use a normal video.
- Phones get smaller clips. People who prefer less motion get a calmer version.

## Run it

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Credits

City scenes are made with AI from my own photos and a photo of my college from sfscollege.in. Clips on the screens and cards are stock footage from Mixkit. The font is Archivo.

Please don't reuse my photos, name or certificates.
