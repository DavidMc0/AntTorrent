import { AxiosInstance } from 'axios'
import axios from 'axios'

export class Github {
  private axios: AxiosInstance

  constructor() {
    this.axios = axios.create()
  }

  /**
   * Fetches the tag of AntTorrent's latest release, or null if there isn't one yet
   */
  async getVersion(): Promise<string | null> {
    const { data, status } = await this.axios.get('https://api.github.com/repos/DavidMc0/AntTorrent/releases/latest', {
      validateStatus: status => status === 200 || status === 404
    })
    return status === 404 ? null : data.tag_name
  }
}
