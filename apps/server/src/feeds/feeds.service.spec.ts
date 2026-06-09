import { FeedsService } from './feeds.service';

describe('FeedsService', () => {
  let service: FeedsService;
  let enableCleanHtml = true;

  beforeEach(() => {
    enableCleanHtml = true;
    service = new FeedsService(
      {} as any,
      {} as any,
      {
        get: jest.fn((key: string) => {
          if (key === 'feed') {
            return { enableCleanHtml, cronExpression: '0 0 * * *' };
          }
          return undefined;
        }),
      } as any,
      {} as any,
    );
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('extracts the WeChat article body instead of returning the full page', () => {
    const result = service.cleanHtml(`
      <html>
        <head><script>window.secret = true;</script></head>
        <body>
          <div id="js_content" class="rich_media_content">
            <p data-src="https://example.com/a.jpg" style="opacity: 0;">正文</p>
          </div>
          <script>console.log('source code noise')</script>
        </body>
      </html>
    `);

    expect(result).toContain('rich_media_content');
    expect(result).toContain('正文');
    expect(result).toContain('src=https://example.com/a.jpg');
    expect(result).not.toContain('source code noise');
    expect(result).not.toContain('<html>');
  });

  it('does not reuse raw full-page cache entries when clean html is enabled', async () => {
    const getHtmlByUrl = jest
      .spyOn(service, 'getHtmlByUrl')
      .mockResolvedValueOnce('<html>raw page</html>')
      .mockResolvedValueOnce(
        '<div class="rich_media_content">clean body</div>',
      );

    enableCleanHtml = false;
    await expect(service.tryGetContent('cache-key-test')).resolves.toBe(
      '<html>raw page</html>',
    );

    enableCleanHtml = true;
    await expect(service.tryGetContent('cache-key-test')).resolves.toBe(
      '<div class="rich_media_content">clean body</div>',
    );
    expect(getHtmlByUrl).toHaveBeenCalledTimes(2);
  });
});
