import cv2, sys
for v in sys.argv[1:]:
    im=cv2.imread(f'final_{v}.jpg')
    d=cv2.fastNlMeansDenoisingColored(im,None,5,6,7,21)
    # 少しだけシャープに戻す
    bl=cv2.GaussianBlur(d,(0,0),1.2); d=cv2.addWeighted(d,1.25,bl,-0.25,0)
    cv2.imwrite(f'photo_{v}.jpg',d,[cv2.IMWRITE_JPEG_QUALITY,93])
    print('ok',v)
