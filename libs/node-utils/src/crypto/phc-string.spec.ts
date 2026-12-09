import { PhcString } from './phc-string';

describe('PhcString', () => {
  const ARGON2 = '$argon2id$v=19$m=1024,t=2,p=1$Ww/2i/uMpxfQge+gYmXTHA$ZILl7UPf+2mqayJ35RKrw87+yDLmrxis3qgKsng2kbk';

  it('should read the parts of a PHC string', () => {
    const phc = PhcString.parse(ARGON2);

    expect(phc).toEqual({
      id: 'argon2id',
      version: 19,
      params: { m: '1024', t: '2', p: '1' },
      salt: Buffer.from('Ww/2i/uMpxfQge+gYmXTHA', 'base64'),
      hash: Buffer.from('ZILl7UPf+2mqayJ35RKrw87+yDLmrxis3qgKsng2kbk', 'base64'),
    });
    expect(phc?.hash).toHaveLength(32);
  });

  it('should write what it read', () => {
    expect(PhcString.format(PhcString.parse(ARGON2)!)).toBe(ARGON2);
  });

  it('should read strings without version or parameters', () => {
    expect(PhcString.parse('$scrypt$ln=10,r=8,p=1$c2FsdA$aGFzaA')).toMatchObject({ id: 'scrypt', params: { ln: '10', r: '8', p: '1' } });
    expect(PhcString.parse('$scrypt$ln=10,r=8,p=1$c2FsdA$aGFzaA')?.version).toBeUndefined();
    expect(PhcString.parse('$plain$c2FsdA$aGFzaA')).toMatchObject({ id: 'plain', params: {} });
    expect(PhcString.parse('$x$v=1$c2FsdA$aGFzaA')).toMatchObject({ id: 'x', version: 1, params: {} });
  });

  it.each([
    ['empty', ''],
    ['no leading $', 'argon2id$v=19$m=1,t=1,p=1$c2FsdA$aGFzaA'],
    ['no hash', '$argon2id$v=19$m=1,t=1,p=1$c2FsdA'],
    ['bad salt', '$argon2id$v=19$m=1,t=1,p=1$c2F*dA$aGFzaA'],
    ['padded hash', '$argon2id$v=19$m=1,t=1,p=1$c2FsdA$aGFzaA=='],
    ['bad parameter', '$argon2id$v=19$m=1,t,p=1$c2FsdA$aGFzaA'],
    ['upper-case id', '$Argon2id$v=19$m=1,t=1,p=1$c2FsdA$aGFzaA'],
    ['extra part', '$argon2id$v=19$m=1,t=1,p=1$x=1$c2FsdA$aGFzaA'],
    ['bcrypt', '$2b$04$upfmFt9QCFXSC/Jhw.DhB.w8uKHoOdtbjTaNAN281p4HGdzFJpFmq'],
    ['not a string', 42 as unknown as string],
  ])('should not read %s', (_, text) => {
    expect(PhcString.parse(text)).toBeUndefined();
  });

  it('should encode without padding', () => {
    expect(PhcString.encode(Buffer.from('ab'))).toBe('YWI');
  });
});
