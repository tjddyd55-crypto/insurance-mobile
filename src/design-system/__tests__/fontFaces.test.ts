import { faceFor } from '../fontFaces';

describe('embedded UI fonts', () => {
  it('selects real faces and avoids double bold', () => {
    expect(faceFor('400').fontFamily).toBe('Pretendard-Regular');
    expect(faceFor('500').fontFamily).toBe('Pretendard-Medium');
    expect(faceFor('600').fontFamily).toBe('Pretendard-SemiBold');
    expect(faceFor('bold')).toEqual({ fontFamily: 'Pretendard-Bold', fontWeight: 'normal' });
    expect(faceFor('900')).toEqual(faceFor('700'));
  });
});
