import { Controller, Get, Response, Render } from '@nestjs/common';
import { AppService } from './app.service';
import { ConfigService } from '@nestjs/config';
import { ConfigurationType } from './configuration';
import { Response as Res } from 'express';

@Controller()
export class AppController {
  constructor(
    private readonly appService: AppService,
    private readonly configService: ConfigService,
  ) {}

  @Get()
  getHello(@Response() res: Res) {
    return res.redirect('/dash/login');
  }

  @Get('/robots.txt')
  forRobot(): string {
    return 'User-agent:  *\nDisallow:  /';
  }

  @Get('favicon.ico')
  getFavicon(@Response() res: Res) {
    res.setHeader('Content-Type', 'image/svg+xml');
    res.send(`<?xml version="1.0" encoding="UTF-8"?>
<svg width="22.5811787px" height="31px" viewBox="0 0 22.5811787 31" version="1.1" xmlns="http://www.w3.org/2000/svg">
  <title>Logo品牌色</title>
  <g id="页面-1" stroke="none" stroke-width="1" fill="none" fill-rule="evenodd">
    <path d="M20.6994521,27.1649485 C21.7388207,27.1649485 22.5811787,28.0234202 22.5811787,29.0825139 C22.5811787,30.1415283 21.7388207,31 20.6994521,31 C19.6600836,31 18.8176489,30.1415283 18.8176489,29.0825139 C18.8176489,28.0234202 19.6600836,27.1649485 20.6994521,27.1649485 Z M10.1928538,0 L10.4734957,0.00377349994 C15.9731345,0.151880481 20.3857863,4.64105791 20.3857863,10.1572189 L20.3857863,18.9253348 C20.3857863,24.53499 15.8222854,29.0824742 10.1929325,29.0824742 L9.9122906,29.0787008 C4.41265184,28.9305964 0,24.4414958 0,18.9253348 L0,10.1572189 C0,4.54756366 4.5635009,0 10.1928538,0 Z M10.0361189,5.75257732 L9.82070014,5.75740994 C7.32249553,5.8697682 5.33166719,7.92724107 5.33166719,10.4489905 L5.33166719,19.272659 C5.33166719,21.8663784 7.43788231,23.9690722 10.0360399,23.9690722 L10.2514587,23.9642394 C12.7496633,23.851877 14.7404916,21.7943307 14.7404916,19.272659 L14.7404916,10.4489905 C14.7404916,7.85519109 12.6342765,5.75257732 10.0361189,5.75257732 Z" id="Logo品牌色" fill="#01CFE2"></path>
  </g>
</svg>`);
  }

  @Get('/dash*')
  @Render('index.hbs')
  dashRender() {
    const { originUrl: weweRssServerOriginUrl } =
      this.configService.get<ConfigurationType['feed']>('feed')!;
    const { code } = this.configService.get<ConfigurationType['auth']>('auth')!;

    return {
      weweRssServerOriginUrl,
      enabledAuthCode: !!code,
      iconUrl: weweRssServerOriginUrl
        ? `${weweRssServerOriginUrl}/favicon.ico`
        : '/favicon.ico',
    };
  }
}
