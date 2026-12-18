import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const channelId = 'UC' + 'a'.repeat(22);
function loadFeeds(fetch) {
  const env = { window: {}, URL, fetch, setTimeout, clearTimeout, AbortController };
  for (const name of ['playlists', 'feeds']) runInNewContext(read('www/' + name + '.js'), env);
  return env.window.StudyTubeFeeds;
}

function page({ handle = 'drawing', path = 'videos', id = channelId } = {}) {
  const meta = {
    externalId: id, title: 'Drawing',
    ownerUrls: ['https://www.youtube.com/@' + handle],
    channelUrl: 'https://www.youtube.com/channel/' + channelId
  };
  const row = content => ({ richItemRenderer: { content } });
  const video = { contentId: '1234567890Z', contentType: 'LOCKUP_CONTENT_TYPE_VIDEO',
    metadata: { lockupMetadataViewModel: { title: { content: 'Shapes and lines' } } } };
  const contents = [
    row({ lockupViewModel: video }),
    row({ lockupViewModel: video }),
    row({ videoRenderer: { videoId: 'abcdefghijk', title: { simpleText: 'Colour' } } }),
    row({ videoRenderer: { videoId: '12345678901', title: { simpleText: 'Other creator' },
      ownerText: { runs: [{ navigationEndpoint: { browseEndpoint: { browseId: 'UC' + 'b'.repeat(22) } } }] } } }),
    row({ lockupViewModel: { ...video, contentId: '12345678902', contentType: 'LOCKUP_CONTENT_TYPE_PLAYLIST' } })
  ];
  const tabRenderer = {
    selected: true, endpoint: { commandMetadata: { webCommandMetadata: { url: '/@drawing/' + path } } },
    content: { richGridRenderer: { contents } }
  };
  const data = { metadata: { channelMetadataRenderer: meta },
    contents: { twoColumnBrowseResultsRenderer: { tabs: [{ tabRenderer }] } } };
  return '<script>var ytInitialData = ' + JSON.stringify(data) + ';</script>';
}

test('shared link uses the Videos tab when feed lookup and directory both fail', async () => {
  const calls = [];
  const feeds = loadFeeds(async (url, options) => {
    calls.push(url);
    assert.equal(options.credentials, 'omit');
    if (url.startsWith('https://api.rss2json.com/')) return new Response('', { status: 422 });
    if (url.startsWith('https://cloud.feedly.com/')) return Response.json({ results: [] });
    assert.equal(url, 'https://r.jina.ai/https://www.youtube.com/@drawing/videos');
    return new Response(page());
  });
  const answer = await feeds.resolve(feeds.input('https://youtube.com/@drawing?si=samplecode'));
  assert.equal(calls.length, 3);
  assert.ok(calls.every(url => !url.includes('samplecode')));
  assert.equal(answer.channelId, channelId);
  assert.deepEqual(Array.from(answer.videos, v => v.title), ['Shapes and lines', 'Colour']);
});

test('reject wrong creators and ignore recommendations from the home tab', () => {
  const feeds = loadFeeds();
  const requested = feeds.input('@drawing');
  assert.throws(() => feeds.channelPage(page({ handle: 'different' }), requested));
  assert.throws(() => feeds.channelPage(page({ id: 'UC' + 'b'.repeat(22) }), requested));
  assert.equal(feeds.channelPage(page({ path: 'featured' }), requested).videos, undefined);
});

test('saved Lisane Surafi channel matches shared link and preserves the order of 100 unique uploads', () => {
  const feeds = loadFeeds();
  const raw = read('examples/lisane-surafi.json');
  const saved = JSON.parse(raw);
  const parsed = feeds.parseFile(raw);
  assert.equal(feeds.input('https://youtube.com/@lisanesurafi?si=example').handle, saved.handle);
  assert.equal(parsed.channelId, 'UCr4XAXnNuTyJ0u-4HzSu5Lg');
  const ids = Array.from(parsed.videos, v => v.videoId);
  assert.equal(new Set(ids).size, 100);
  assert.deepEqual(ids, saved.videos.map(v => v.id));
});
