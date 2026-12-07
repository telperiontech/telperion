import { MemoryMailTransport } from './memory-mail-transport';

/**
 * A mail as nodemailer hands it to a transport
 */
function message<Data>(data: Data): MemoryMailTransport.Message<Data> {
  return {
    data,
    message: { getEnvelope: () => ({ from: 'app@example.com', to: ['carol@example.com'] }), messageId: () => '<1@example.com>' },
  };
}

describe('MemoryMailTransport', () => {
  it('should keep every mail in order', () => {
    const transport = new MemoryMailTransport();
    const callback = jest.fn();

    transport.send(message({ to: 'carol@example.com', subject: 'First' }), callback);
    transport.send(message({ to: 'dave@example.com', subject: 'Second' }), callback);

    expect(transport.sent).toEqual([
      { to: 'carol@example.com', subject: 'First' },
      { to: 'dave@example.com', subject: 'Second' },
    ]);
  });

  it('should report each mail as accepted, with its envelope and message id', () => {
    const transport = new MemoryMailTransport();
    const callback = jest.fn();

    transport.send(message({ to: 'carol@example.com' }), callback);

    expect(callback).toHaveBeenCalledWith(null, {
      envelope: { from: 'app@example.com', to: ['carol@example.com'] },
      messageId: '<1@example.com>',
    });
  });

  it('should name itself like a nodemailer transport', () => {
    expect(new MemoryMailTransport()).toMatchObject({ name: 'memory', version: '1' });
  });
});
