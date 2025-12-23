# Get Community Info By Id

> Get community info by community id. Price: 20 credits per call. Note: This API is a bit slow, we are still optimizing it.

## OpenAPI

````yaml GET /twitter/community/info
openapi: 3.0.1
info:
  title: TwitterAPI.io the most stable/fastest/cheapest twitter api.
  description: Provide the most stable/fastest/cheapest twitter api.
  license:
    name: MIT
  version: 1.0.0
servers:
  - url: https://api.twitterapi.io
security:
  - ApiKeyAuth: []
paths:
  /twitter/community/info:
    get:
      description: >-
        Get community info by community id. Price: 20 credits per call. Note:
        This API is a bit slow, we are still optimizing it.
      parameters:
        - name: community_id
          in: query
          description: id of the community
          required: true
          schema:
            type: string
            format: string
      responses:
        '200':
          description: Community info response
          content:
            application/json:
              schema:
                type: object
                properties:
                  community_info:
                    type: object
                    properties:
                      id:
                        type: string
                        description: ID of the community
                      name:
                        type: string
                        description: Name of the community
                      description:
                        type: string
                        description: Description of the community
                      question:
                        type: string
                        description: Community question
                      member_count:
                        type: integer
                        description: Number of members in the community
                      moderator_count:
                        type: integer
                        description: Number of moderators in the community
                      created_at:
                        type: string
                        description: Creation date of the community
                      join_policy:
                        type: string
                        description: Join policy of the community
                      invites_policy:
                        type: string
                        description: Invites policy of the community
                      is_nsfw:
                        type: boolean
                        description: Whether the community is NSFW
                      is_pinned:
                        type: boolean
                        description: Whether the community is pinned
                      role:
                        type: string
                        description: User's role in the community
                      primary_topic:
                        type: object
                        properties:
                          id:
                            type: string
                            description: ID of the primary topic
                          name:
                            type: string
                            description: Name of the primary topic
                      banner_url:
                        type: string
                        description: URL of the community banner
                      search_tags:
                        type: array
                        items:
                          type: string
                        description: Search tags for the community
                      rules:
                        type: array
                        items:
                          type: object
                          properties:
                            id:
                              type: string
                              description: ID of the rule
                            name:
                              type: string
                              description: Name of the rule
                            description:
                              type: string
                              description: Description of the rule
                        description: Community rules
                      creator:
                        $ref: '#/components/schemas/UserInfo'
                      admin:
                        $ref: '#/components/schemas/UserInfo'
                      members_preview:
                        type: array
                        items:
                          type: object
                          description: Member information with same structure as creator
                        description: Preview of community members
                  status:
                    type: string
                    description: 'Status of the request: success or error'
                    enum:
                      - success
                      - error
                  msg:
                    type: string
                    description: Message of the request, error message if status is error
        '400':
          description: unexpected error
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/Error'
components:
  schemas:
    UserInfo:
      type: object
      properties:
        type:
          type: string
          enum:
            - user
        userName:
          type: string
          description: The username of the Twitter user
        url:
          type: string
          description: The x.com URL of the user's profile
        id:
          type: string
          description: The unique identifier of the user
        name:
          type: string
          description: The display name of the user
        isBlueVerified:
          type: boolean
          description: Whether the user has Twitter Blue verification
        verifiedType:
          type: string
          description: The type of verification. eg. "government" ,can be empty
        profilePicture:
          type: string
          description: URL of the user's profile picture
        coverPicture:
          type: string
          description: URL of the user's cover picture
        description:
          type: string
          description: The user's profile description
        location:
          type: string
          description: 'The user''s location.for example: 東京の端っこ . may be empty'
        followers:
          type: integer
          description: Number of followers
        following:
          type: integer
          description: Number of accounts following
        canDm:
          type: boolean
          description: Whether the user can receive DMs
        createdAt:
          type: string
          description: >-
            When the account was created.for example: Thu Dec 13 08:41:26 +0000
            2007
        favouritesCount:
          type: integer
          description: Number of favorites
        hasCustomTimelines:
          type: boolean
          description: Whether the user has custom timelines
        isTranslator:
          type: boolean
          description: Whether the user is a translator
        mediaCount:
          type: integer
          description: Number of media posts
        statusesCount:
          type: integer
          description: Number of status updates
        withheldInCountries:
          type: array
          items:
            type: string
          description: Countries where the account is withheld
        affiliatesHighlightedLabel:
          type: object
        possiblySensitive:
          type: boolean
          description: Whether the account may contain sensitive content
        pinnedTweetIds:
          type: array
          items:
            type: string
          description: IDs of pinned tweets
        isAutomated:
          type: boolean
          description: Whether the account is automated
        automatedBy:
          type: string
          description: The account that automated the account
        unavailable:
          type: boolean
          description: Whether the account is unavailable
        message:
          type: string
          description: >-
            The message of the account.eg. "This account is unavailable" or
            "This account is suspended"
        unavailableReason:
          type: string
          description: 'The reason the account is unavailable.eg. "suspended" '
        profile_bio:
          type: object
          properties:
            description:
              type: string
            entities:
              type: object
              properties:
                description:
                  type: object
                  properties:
                    urls:
                      type: array
                      items:
                        type: object
                        properties:
                          display_url:
                            type: string
                          expanded_url:
                            type: string
                          indices:
                            type: array
                            items:
                              type: integer
                          url:
                            type: string
                url:
                  type: object
                  properties:
                    urls:
                      type: array
                      items:
                        type: object
                        properties:
                          display_url:
                            type: string
                          expanded_url:
                            type: string
                          indices:
                            type: array
                            items:
                              type: integer
                          url:
                            type: string
    Error:
      required:
        - error
        - message
      type: object
      properties:
        error:
          type: integer
          format: int32
        message:
          type: string
  securitySchemes:
    ApiKeyAuth:
      type: apiKey
      in: header
      name: X-API-Key

````
