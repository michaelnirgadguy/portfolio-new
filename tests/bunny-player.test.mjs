import test from "node:test";
import assert from "node:assert/strict";
import { getBunnyEmbedUrl } from "../lib/bunny-player.mjs";

const cases = [
  [
    "legacy",
    "https://iframe.mediadelivery.net/embed/550694/ccd2faa5-9ca7-466e-8745-9e84732830f9",
    "https://player.mediadelivery.net/embed/550694/ccd2faa5-9ca7-466e-8745-9e84732830f9"
  ],
  [
    "current",
    "https://player.mediadelivery.net/embed/550694/ccd2faa5-9ca7-466e-8745-9e84732830f9",
    "https://player.mediadelivery.net/embed/550694/ccd2faa5-9ca7-466e-8745-9e84732830f9"
  ],
  [
    "query and fragment",
    "https://iframe.mediadelivery.net/embed/550694/ccd2faa5-9ca7-466e-8745-9e84732830f9?token=a%2Bb&expires=123&t=30s&autoplay=false#chapter",
    "https://player.mediadelivery.net/embed/550694/ccd2faa5-9ca7-466e-8745-9e84732830f9?token=a%2Bb&expires=123&t=30s&autoplay=false#chapter"
  ],
  [
    "http",
    "http://iframe.mediadelivery.net/embed/550694/ccd2faa5-9ca7-466e-8745-9e84732830f9",
    "https://player.mediadelivery.net/embed/550694/ccd2faa5-9ca7-466e-8745-9e84732830f9"
  ],
  [
    "youtube",
    "https://youtu.be/dliU3jfUtBc",
    null
  ],
  [
    "invalid",
    "not a URL",
    null
  ],
  [
    "spoof host",
    "https://iframe.mediadelivery.net.evil.example/embed/550694/ccd2faa5-9ca7-466e-8745-9e84732830f9",
    null
  ],
  [
    "host in query",
    "https://example.com/?next=https://iframe.mediadelivery.net/embed/550694/ccd2faa5-9ca7-466e-8745-9e84732830f9",
    null
  ],
  [
    "direct play",
    "https://player.mediadelivery.net/play/550694/video",
    null
  ],
  [
    "assets",
    "https://assets.mediadelivery.net/playerjs/playerjs-latest.min.js",
    null
  ],
  [
    "empty video",
    "https://player.mediadelivery.net/embed/550694/",
    null
  ]
];

for (const [label, input, expected] of cases) {
  test(label, () => {
    assert.equal(getBunnyEmbedUrl(input), expected);
  });
}
