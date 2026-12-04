import { createStore } from './state';

describe('notification createStore', () => {
  test('assigns an id and notifies subscribers on add', () => {
    const store = createStore();
    const listener = jest.fn();
    store.subscribe(listener);

    store.addNotification({ title: 'Saved', variant: 'success' });

    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.getNotifications()).toHaveLength(1);
    expect(store.getNotifications()[0]).toEqual(
      expect.objectContaining({
        title: 'Saved',
        variant: 'success',
        id: expect.any(String),
      })
    );
  });

  test('removeNotification deletes by id and notifies', () => {
    const store = createStore();
    const listener = jest.fn();
    store.subscribe(listener);

    store.addNotification({ title: 'One', id: 'n1' });
    store.addNotification({ title: 'Two', id: 'n2' });
    listener.mockClear();

    store.removeNotification('n1');

    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.getNotifications().map(n => n.id)).toEqual(['n2']);
  });

  test('clearNotifications empties the list and notifies', () => {
    const store = createStore();
    const listener = jest.fn();
    store.subscribe(listener);

    store.addNotification({ title: 'One' });
    store.addNotification({ title: 'Two' });
    listener.mockClear();

    store.clearNotifications();

    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.getNotifications()).toEqual([]);
  });

  test('unsubscribe stops further notifications', () => {
    const store = createStore();
    const listener = jest.fn();
    const unsubscribe = store.subscribe(listener);

    store.addNotification({ title: 'One' });
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe();
    store.addNotification({ title: 'Two' });
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
