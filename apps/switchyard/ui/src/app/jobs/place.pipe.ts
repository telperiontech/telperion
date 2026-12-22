import { Pipe, PipeTransform } from '@angular/core';

/** The words for where a job runs or ran: a machine's name, or one of the places that are none. */
@Pipe({ name: 'place' })
export class PlacePipe implements PipeTransform {
  private static readonly WORDS: Readonly<Record<string, string>> = {
    hosted: 'GitHub-hosted',
    unknown: 'Unknown machine',
    '': 'Never started',
  };

  transform(place: string): string {
    return PlacePipe.WORDS[place] ?? place;
  }
}
