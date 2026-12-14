from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
p=Path(__file__).resolve().parents[1];out=p/'miniprogram/assets';out.mkdir(parents=True,exist_ok=True);web=p/'assets';web.mkdir(exist_ok=True)
font='C:/Windows/Fonts/msyh.ttc'
for name,title,subtitle in [('campus','校内说说','校园里的小事，都有回声'),('class','班级邀请','确认班级 · 自愿申请加入'),('buddy','一起找搭子','查看安排 · 确认实时名额'),('lost','失物招领','公开必要线索 · 私下核对认领')]:
 im=Image.new('RGB',(600,480),'#f6f5ef');d=ImageDraw.Draw(im);d.rounded_rectangle((32,32,568,448),radius=28,fill='#dfe8d6');d.text((65,83),'校内说说',font=ImageFont.truetype(font,28),fill='#426047');d.text((65,181),title,font=ImageFont.truetype(font,60),fill='#243c32');d.text((65,290),subtitle,font=ImageFont.truetype(font,25),fill='#426047');d.line((65,361,535,361),fill='#bdcdb4',width=2);d.text((65,384),'自主分享 · 不公开私人信息',font=ImageFont.truetype(font,22),fill='#426047');im.save(out/('share-'+name+'-v2.png'));im.save(web/('share-'+name+'-v2.png'))
print('分享封面已生成')
